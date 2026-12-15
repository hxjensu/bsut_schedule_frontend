# frozen_string_literal: true

module Admin
  module Schedules
    class PlannerController < Admin::BaseController
      def catalog
        gateway = ScheduleWeb::Container["gateways.admin.workload"]
        token = token_store.access_token
        if params[:kind] == "group"
          return head :forbidden unless current_account&.has_role?("super_admin") || current_account&.has_role?("faculty_admin")
          group_id, group_semester_id, faculty_id = %i[group_id group_semester_id faculty_id].map { |key| Integer(params[key], exception: false) }
          return head :unprocessable_entity unless [group_id, group_semester_id, faculty_id].all? { |id| id&.positive? }
          groups = ScheduleWeb::Container["gateways.admin.teachers_workspace"]
          semesters = groups.student_group_semesters(access_token: token, group_id:)
          specialities = groups.faculty_specialities(access_token: token, faculty_id:)
          admission_years = groups.admission_years(access_token: token)
          return render json: { message: "Не удалось загрузить сведения о группе." }, status: :service_unavailable if semesters.failure? || specialities.failure? || admission_years.failure?
          semester = Array(semesters.value!.data).find { |row| row[:id].to_i == group_semester_id }
          return head :not_found unless semester
          return render json: { admission_years: Array(admission_years.value!.data).map { |row| row[:year].to_i }, students_now: semester[:students_now], duration: semester[:duration], specialities: Array(specialities.value!.data).map { |row| { id: row[:id].to_i, label: row[:name] } } }
        end
        if %w[subjects rooms].include?(params[:kind])
          query = params[:q].to_s.strip.first(120)
          return render json: { options: [] }, status: :unprocessable_entity if query.length < 3
          result = params[:kind] == "subjects" ? gateway.search_subjects(access_token: token, query:) : gateway.search_rooms(access_token: token, query:)
          return render json: { message: "Не удалось загрузить варианты." }, status: :service_unavailable if result.failure?
          options = Array(result.value!.data).map do |row|
            { id: row[:id].to_i, label: [row[:number], row[:name], row[:building_name]].compact_blank.join(" · ") }
          end
          return render json: { options: }
        end
        department = Integer(params[:department_id], exception: false)
        return head :unprocessable_entity unless department&.positive?
        teachers = gateway.memberships(access_token: token, kafedra_id: department)
        activities = gateway.activity_types(access_token: token)
        semester_id = Integer(params[:semester_id], exception: false)
        requirement_id = Integer(params[:requirement_id], exception: false)
        return head :unprocessable_entity unless semester_id&.positive? && requirement_id&.positive?
        workload = gateway.load(access_token: token, mode: :department, faculty_id: nil, semester_id:, kafedra_id: department)
        return render json: { message: "Не удалось загрузить справочники и группы потока." }, status: :service_unavailable if teachers.failure? || activities.failure? || workload.failure?
        rows = Array(workload.value!.data[:data])
        source = rows.find { |row| row[:id].to_i == requirement_id }
        return head :not_found unless source
        assignment_ids = ->(row, key) do
          if key == :teachers
            Array(row[:teachers]).map { |item| item[:teacher_on_kafedra_id].to_i }.reject(&:zero?).uniq.sort
          else
            Array(row[:reservations]).filter_map { |item| item.dig(:room, :id)&.to_i }.uniq.sort
          end
        end
        siblings = rows.filter_map do |row|
          next unless row.dig(:stream, :subject, :id) == source.dig(:stream, :subject, :id) &&
                      row.dig(:activity_type, :id) == source.dig(:activity_type, :id) &&
                      row[:hours_per_event] == source[:hours_per_event]
          { group_id: row.dig(:stream, :group_semester_id).to_i, id: row[:id].to_i,
            matching_assignments: assignment_ids.call(source, :teachers).any? && assignment_ids.call(source, :rooms).any? &&
              assignment_ids.call(row, :teachers) == assignment_ids.call(source, :teachers) &&
              assignment_ids.call(row, :rooms) == assignment_ids.call(source, :rooms) }
        end
        if params[:kind] == "stream"
          schedule = ScheduleWeb::Container["gateways.admin.schedule_workspace"]
          slot_result = schedule.time_slots(access_token: token)
          week_result = schedule.week_types(access_token: token)
          return render json: { message: "Не удалось проверить расписание групп потока." }, status: :service_unavailable if slot_result.failure? || week_result.failure?
          slots = Array(slot_result.value!.data)
          signatures = slots.to_h { |slot| [slot[:id].to_i, [slot[:call_number].to_i, slot[:start_time].to_s[/\d{2}:\d{2}/], slot[:end_time].to_s[/\d{2}:\d{2}/]]] }
          canonical = signatures.group_by { |_id, signature| signature }.values.each_with_object({}) do |entries, map|
            smallest = entries.map(&:first).min
            entries.each { |id, _signature| map[id] = smallest }
          end
          weeks = Array(week_result.value!.data).to_h { |row| [row[:id].to_i, row[:code]] }
          candidates = siblings.select { |entry| entry[:matching_assignments] && entry[:id] != requirement_id }
          grid_results = candidates.each_slice(4).flat_map do |batch|
            batch.map do |entry|
              Async::Task.current.async { [entry, schedule.group_grid(access_token: token, group_semester_id: entry[:group_id], period: "semester")] }
            end.map(&:wait)
          end
          return render json: { message: "Не удалось проверить расписание групп потока." }, status: :service_unavailable if grid_results.any? { |_entry, result| result.failure? }
          return render json: { groups: grid_results.map do |entry, result|
            row = rows.find { |item| item[:id].to_i == entry[:id] }
            events = Array(result.value!.data).map do |event|
              { id: event[:id].to_s, load_requirement_id: event[:load_requirement_id].to_i, specific_date: event[:specific_date],
                day: event[:day_of_week].to_i, time_slot_id: canonical.fetch(event[:time_slot_id].to_i, event[:time_slot_id].to_i),
                week_type_id: event[:week_type_id].to_i, week: weeks.fetch(event[:week_type_id].to_i, "both"),
                status: event[:status].to_s, subgroup: event[:subgroup_number].to_i,
                teacher_ids: Array(event[:teachers]).map { |teacher| (teacher[:teacher_on_kafedra_id] || teacher[:id]).to_i },
                room_ids: [event[:room_id].to_i, *Array(event[:additional_rooms]).map { |room| room[:id].to_i }].reject(&:zero?).uniq }
            end
            entry.merge(remaining: row[:control_sum].to_f, events:)
          end }
        end
        render json: {
          load_groups: siblings,
          teachers: Array(teachers.value!.data).map do |row|
            person = row[:teacher].is_a?(Hash) ? row[:teacher] : row
            { id: row[:id].to_i, label: [person[:last_name], person[:first_name], person[:middle_name]].compact_blank.join(" ").presence || row[:name] }
          end,
          activities: Array(activities.value!.data).map { |row| { id: row[:id].to_i, label: row[:name].presence || row[:short_name] } }
        }
      end

      def create
        commands = params.permit(commands: [:operation, :id, { attributes: [:load_requirement_id, :call_number, :week_type_code, :week_type_recommendation, :day_of_week, :time_slot_id, :week_type_id, :subgroup_number, :room_id, :status, :specific_date, :subject_id, :activity_type_id, :hours_assigned, :hours_per_event, :split_strategy, :speciality_id, :year_of_admission, :funding_basis, :students_now, :duration, { load_requirement_ids: [], group_semester_ids: [], teacher_on_kafedra_ids: [], event_room_ids: [], room_ids: [] }] }]).to_h["commands"]
        result = ScheduleWeb::Container["gateways.admin.schedule_workspace"].planner(
          access_token: token_store.access_token, commands: commands
        )
        if result.success?
          render json: { message: "Изменения сохранены." }
        else
          message = {
            conflict: "Занята группа, преподаватель или аудитория. Проверьте выбранные назначения. Изменения не сохранены.",
            forbidden: "Недостаточно прав для изменения выбранных групп.",
            hours_exceeded: "Недостаточно часов в нагрузке.",
            invalid_request: "Проверьте нагрузку, преподавателей, аудитории и тип недели.",
            session_expired: "Сессия завершена. Войдите снова."
          }.fetch(result.failure, "Не удалось подтвердить сохранение. Обновите расписание перед повтором.")
          render json: { message: }, status: result.failure == :forbidden ? :forbidden : :unprocessable_entity
        end
      end
    end
  end
end
