# frozen_string_literal: true

module Admin
  class LessonTransfersController < BaseController
    before_action :require_super_admin

    def show
      return show_day_transfers if day_mode?

      load_catalog
      return redirect_for_session if [@semesters, @faculties, @time_slots, @rooms, @groups, @left_grid, @right_grid].compact.any? { |result| result.failure? && result.failure == :session_expired }

      @admin_react_bootstrap = lesson_transfers_react_bootstrap
    end

    def move
      attributes = move_attributes
      result = gateway.create_transfer(access_token: token_store.access_token, event_id: params[:event_id], attributes:)
      failure = case result.failure? ? result.failure : nil
      when :stale_occurrence then "На исходную дату занятие не найдено. Обновите расписание и проверьте даты учебных периодов группы."
      when :slot_taken then "Выбранное время занято для группы, преподавателя или аудитории."
      when :forbidden then "Недостаточно прав для изменения занятия или выбранного преподавателя."
      when :invalid_request then "Проверьте дату, время и выбранные назначения."
      else "Не удалось сохранить изменение. Повторите попытку после обновления расписания."
      end
      finish_mutation(result, success: "Изменение занятия сохранено.", failure:, draft: { kind: "move", event_id: params[:event_id], attributes: })
    end

    def assignment_candidates
      result = gateway.transfer_assignment_candidates(access_token: token_store.access_token,
        event_id: params[:event_id], kind: params[:kind], query: params[:q], ids: params[:ids])
      return render(json: { data: result.value!.data.fetch("data") }) if result.success?

      if result.failure == :session_expired
        token_store.clear
        return render json: { error: "Сессия истекла. Обновите страницу." }, status: :unauthorized
      end
      status = case result.failure
      when :forbidden then :forbidden
      when :invalid_request then :unprocessable_entity
      else :service_unavailable
      end
      render json: { error: "Не удалось загрузить варианты. Повторите поиск." }, status: status
    end

    def swap
      attributes = swap_attributes
      result = gateway.swap_event(access_token: token_store.access_token, event_id: params[:event_id], attributes:)
      finish_mutation(result, success: "Занятия обменены местами.", failure: "Не удалось обменять занятия. Проверьте даты и занятость ячеек.", draft: { kind: "swap", event_id: params[:event_id], attributes: })
    end

    def cancel
      attributes = params.require(:event_transfer).permit(:original_date, :reason).to_h.symbolize_keys
        .merge(transfer_type: "cancelled")
      result = gateway.create_transfer(access_token: token_store.access_token, event_id: params[:event_id], attributes:)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      feedback = result.success? ? { notice: "Занятие отменено только на выбранную дату." } :
        { alert: "Не удалось отменить занятие. Обновите расписание: занятие могло быть перенесено или изменено.",
          lesson_cancellation_draft: attributes.merge(event_id: params[:event_id]) }
      redirect_to admin_transfers_path(transfer_context), status: :see_other, flash: feedback
    end

    def batch
      moves = Array(params.dig(:batch, :moves)).filter_map do |move|
        next unless move.respond_to?(:permit)

        move.permit(:event_id, :source_date, :target_date).to_h.symbolize_keys
      end
      reason = params.dig(:batch, :reason).to_s.first(500)
      result = gateway.batch_transfer(access_token: token_store.access_token, moves:, reason:)
      finish_mutation(result, success: "Выбранные занятия перенесены.",
                      failure: "Не удалось перенести выбранные занятия. Проверьте даты и занятость ячеек.",
                      draft: { kind: "batch", moves:, reason: })
    end

    def revert
      result = gateway.revert_transfer(access_token: token_store.access_token, id: params[:id])
      return redirect_for_session if result.failure? && result.failure == :session_expired

      feedback = if result.success?
                   { notice: "Изменение отменено. Занятие возвращено в исходное расписание." }
      else
                   { alert: "Не удалось отменить перенос. Исходная ячейка могла стать занятой; обновите расписание и проверьте его." }
      end
      redirect_to admin_transfers_path(transfer_context), status: :see_other, flash: feedback
    end

    private

    def gateway = ScheduleWeb::Container["gateways.admin.schedule_workspace"]
    def day_gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]

    def require_super_admin
      return if current_account&.role == "super_admin"

      redirect_to admin_schedule_path, alert: "Раздел доступен только главному администратору.", status: :see_other
    end

    def load_catalog
      @semesters = gateway.semesters(access_token: token_store.access_token)
      @faculties = gateway.faculties(access_token: token_store.access_token)
      @time_slots = gateway.time_slots(access_token: token_store.access_token)
      @rooms = day_gateway.rooms(access_token: token_store.access_token, page: 1, per_page: 100)
      @semester_id = positive_integer(params[:semester_id]) || resolve_semester
      @faculty_id = positive_integer(params[:faculty_id])
      @groups = @faculty_id && @semester_id ? gateway.groups(access_token: token_store.access_token, faculty_id: @faculty_id, semester_id: @semester_id) : success([])
      @group_semester_id = positive_integer(params[:group_semester_id])
      @left_date = parsed_date(params[:left_date]) || Date.current
      @right_date = parsed_date(params[:right_date]) || (@left_date + 1.day)
      @left_grid = @group_semester_id ? gateway.group_occurrences(access_token: token_store.access_token, group_semester_id: @group_semester_id, date: @left_date) : success({})
      @right_grid = @group_semester_id ? gateway.group_occurrences(access_token: token_store.access_token, group_semester_id: @group_semester_id, date: @right_date) : success({})
      @semester_rows = catalog_rows(@semesters)
      @faculty_rows = catalog_rows(@faculties)
      @group_rows = catalog_rows(@groups, key: :group_semester_id)
      @time_slot_rows = catalog_rows(@time_slots)
      @room_rows = catalog_rows(@rooms)
      @left_events = occurrence_rows(@left_grid, @left_date)
      @right_events = occurrence_rows(@right_grid, @right_date)
      @transfer_journal = [@left_grid, @right_grid].select(&:success?).flat_map do |result|
        Array(result.value!.data["transfers"]).map(&:deep_symbolize_keys)
      end.uniq { |entry| entry[:id] }.sort_by { |entry| [entry[:original_date].to_s, entry[:id].to_i] }.reverse
      @catalog_unavailable = [@semesters, @faculties, @time_slots, @groups].compact.any?(&:failure?)
    end

    def show_day_transfers
      @page = positive_integer(params[:page]) || 1
      @transfers = day_gateway.weekday_transfers(access_token: token_store.access_token, page: @page, per_page: 50)
      @semesters = gateway.semesters(access_token: token_store.access_token)
      @faculties = gateway.faculties(access_token: token_store.access_token)
      @semester_id = positive_integer(params[:semester_id]) || resolve_semester
      @faculty_id = positive_integer(params[:faculty_id])
      groups = if @faculty_id && @semester_id
                 gateway.groups(access_token: token_store.access_token, faculty_id: @faculty_id, semester_id: @semester_id)
      else
                 success([])
      end
      @groups_unavailable = groups.failure?
      @groups = groups.success? ? Array(groups.value!.data).map(&:deep_symbolize_keys) : []
      @group_semester_id = positive_integer(params[:group_semester_id])
      @weekday_transfer_semesters = catalog_rows(@semesters).map do |semester|
        {
          id: positive_integer(semester[:id]),
          title: "#{semester[:number]} семестр",
          detail: [semester[:start_year], semester[:end_year]].compact.join("/")
        }
      end
      @weekday_transfer_faculties = catalog_rows(@faculties).map do |faculty|
        {
          id: positive_integer(faculty[:id]),
          title: faculty[:name].presence || faculty[:short_name] || "Факультет из каталога",
          detail: faculty[:short_name].presence
        }
      end
      @weekday_transfer_groups = @groups.filter_map do |group|
        student_group_id = positive_integer(group[:id])
        group_semester_id = positive_integer(group[:group_semester_id])
        next unless student_group_id && group_semester_id

        {
          student_group_id:,
          group_semester_id:,
          title: "#{group[:speciality_name].presence || 'Группа'}-#{group[:course].presence || '—'}#{group[:funding_basis] == 'paid' ? '2' : '1'}",
          detail: [group[:speciality_name], ("#{group[:course]} курс" if group[:course].present?)].compact_blank.join(" · ").presence
        }
      end
      @weekday_transfer_selected_group_id = @weekday_transfer_groups.find { |group| group[:group_semester_id] == @group_semester_id }&.fetch(:student_group_id)
      @day_month = (parsed_date(params[:month]) || Date.current).beginning_of_month
      @day_source = parsed_date(params[:day_source])
      @day_target = parsed_date(params[:day_target])
      @day_preview = if @weekday_transfer_selected_group_id && @day_source && @day_target && @day_source != @day_target
                       gateway.group_occurrences(access_token: token_store.access_token, group_semester_id: @group_semester_id, date: @day_source)
      end
      @day_events = if @day_preview&.success?
                      Array(@day_preview.value!.data["occurrences"]).map(&:deep_symbolize_keys).select do |event|
                        event[:date].to_s == @day_source.iso8601 && %w[scheduled moved_in holiday_makeup].include?(event[:state]) && event[:status] != "cancelled"
                      end
      else
                      []
      end
      return redirect_for_session if [@transfers, @semesters, @faculties, groups, @day_preview].compact.any? { |result| result.failure? && result.failure == :session_expired }

      @admin_react_bootstrap = weekday_transfers_react_bootstrap
      render template: "admin/weekday_transfers/index"
    end

    def weekday_transfers_react_bootstrap
      group_labels = @weekday_transfer_groups.to_h { |group| [group[:student_group_id].to_s, group[:title]] }
      draft = (flash[:weekday_transfer_draft] || {}).to_h.symbolize_keys
      {
        page: "weekday_transfers",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        calendarTabs: admin_calendar_tabs(active: :transfers),
        context: {
          semesterId: @semester_id, facultyId: @faculty_id, groupSemesterId: @group_semester_id,
          studentGroupId: @weekday_transfer_selected_group_id, month: @day_month.iso8601,
          sourceDate: @day_source&.iso8601, targetDate: @day_target&.iso8601
        },
        semesters: @weekday_transfer_semesters,
        faculties: @weekday_transfer_faculties,
        groups: @weekday_transfer_groups.map do |group|
          {
            studentGroupId: group[:student_group_id], groupSemesterId: group[:group_semester_id],
            title: group[:title], detail: group[:detail]
          }
        end,
        transfers: rows(@transfers).map do |transfer|
          group_id = positive_integer(transfer[:student_group_id])
          {
            id: transfer[:id], transferDate: transfer[:transfer_date].to_s,
            followsWeekday: positive_integer(transfer[:follows_weekday]) || 0,
            studentGroupId: group_id, groupLabel: group_id ? (group_labels[group_id.to_s] || "Выбранная группа") : "Все группы",
            reason: transfer[:reason].presence
          }
        end,
        dayEvents: @day_events.map do |event|
          {
            id: event[:id], time: event[:time_slot_start_time].to_s[/\d{2}:\d{2}/].to_s,
            subject: event[:subject_short_name].presence || event[:subject_name].presence || "Занятие"
          }
        end,
        draft: {
          transferDate: draft[:transfer_date].to_s,
          followsWeekday: positive_integer(draft[:follows_weekday]),
          studentGroupId: positive_integer(draft[:student_group_id]),
          reason: draft[:reason].to_s
        },
        state: {
          semestersFailed: @semesters.failure?, facultiesFailed: @faculties.failure?,
          transfersFailed: @transfers.failure?, groupsFailed: @groups_unavailable,
          previewFailed: @day_preview&.failure? || false, previewLoaded: @day_preview&.success? || false
        },
        pageNumber: @page,
        urls: {
          index: admin_transfers_path(mode: "days"), create: admin_weekday_transfers_path,
          destroyTemplate: admin_weekday_transfer_path("TRANSFER_ID"), batch: admin_lesson_transfer_batch_path,
          logout: session_path
        },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def lesson_transfers_react_bootstrap
      semester_labels = @semester_rows.to_h do |row|
        [row[:id].to_s, "#{row[:number]} семестр · #{row[:start_year]}/#{row[:end_year]}"]
      end
      faculty_labels = @faculty_rows.to_h do |row|
        [row[:id].to_s, row[:name].presence || row[:short_name].to_s]
      end
      group_labels = @group_rows.to_h do |row|
        id = (row[:group_semester_id] || row[:id]).to_s
        label = row[:display_name].presence || row[:group_display_name].presence ||
          "#{row[:speciality_name].presence || 'Группа'}-#{row[:course].presence || '—'}#{row[:funding_basis] == 'paid' ? '2' : '1'}"
        [id, label]
      end
      draft = (flash[:lesson_transfer_draft] || {}).to_h.deep_symbolize_keys
      cancellation_draft = (flash[:lesson_cancellation_draft] || {}).to_h.deep_symbolize_keys
      {
        page: "lesson_transfers",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        calendarTabs: admin_calendar_tabs(active: :transfers),
        context: {
          semesterId: @semester_id, facultyId: @faculty_id, groupSemesterId: @group_semester_id,
          leftDate: @left_date.iso8601, rightDate: @right_date.iso8601,
          selectedSemester: semester_labels[@semester_id.to_s], selectedFaculty: faculty_labels[@faculty_id.to_s],
          selectedGroup: group_labels[@group_semester_id.to_s]
        },
        semesters: @semester_rows.map { |row| { id: row[:id], label: semester_labels[row[:id].to_s] } },
        faculties: @faculty_rows.map { |row| { id: row[:id], label: faculty_labels[row[:id].to_s] } },
        groups: @group_rows.map do |row|
          id = row[:group_semester_id] || row[:id]
          { id:, label: group_labels[id.to_s] }
        end,
        slots: @time_slot_rows.map do |slot|
          {
            id: positive_integer(slot[:id]), callNumber: slot[:call_number],
            startTime: slot[:start_time].to_s[/\d{2}:\d{2}/].to_s,
            endTime: slot[:end_time].to_s[/\d{2}:\d{2}/].to_s
          }
        end,
        leftEvents: lesson_transfer_events(@left_events),
        rightEvents: lesson_transfer_events(@right_events),
        journal: @transfer_journal.map do |entry|
          {
            id: entry[:id], subject: entry[:subject_short_name].presence || entry[:subject_name].presence || "Занятие",
            originalDate: entry[:original_date].to_s, newDate: entry[:new_date].to_s,
            type: entry[:transfer_type].to_s, cancelledAtDestination: entry[:cancelled_at_destination] == true,
            reason: entry[:reason].presence, roomBefore: [entry[:room_number], entry[:room_name]].compact_blank.join(" ").presence,
            assignmentHistory: Array(entry[:assignment_history]).map(&:deep_stringify_keys)
          }
        end,
        state: {
          failed: @catalog_unavailable, semestersFailed: @semesters.failure?, facultiesFailed: @faculties.failure?,
          groupsFailed: @groups.failure?, slotsFailed: @time_slots.failure?, leftFailed: @left_grid.failure?, rightFailed: @right_grid.failure?
        },
        draft: {
          kind: draft[:kind].to_s, eventId: draft[:event_id].to_s,
          attributes: (draft[:attributes] || {}).to_h.deep_stringify_keys,
          cancellation: {
            eventId: cancellation_draft[:event_id].to_s,
            originalDate: cancellation_draft[:original_date].to_s,
            reason: cancellation_draft[:reason].to_s
          }
        },
        urls: {
          index: admin_transfers_path, move: admin_lesson_transfer_move_path, swap: admin_lesson_transfer_swap_path,
          cancel: admin_lesson_transfer_cancel_path, batch: admin_lesson_transfer_batch_path,
          revertTemplate: admin_lesson_transfer_revert_path(id: "TRANSFER_ID"),
          candidates: admin_lesson_transfer_assignment_candidates_path, logout: session_path
        },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def lesson_transfer_events(events)
      events.map do |event|
        {
          id: event[:id], date: event[:date].to_s, timeSlotId: positive_integer(event[:time_slot_id]),
          label: event[:subject_short_name].presence || event[:subject_name].presence || "Занятие",
          subject: event[:subject_name].presence || event[:subject_short_name].presence || "Занятие",
          activity: event[:activity_type_name].to_s, state: event[:state].to_s, status: event[:status].to_s,
          room: [event[:room_number], event[:room_name]].compact_blank.join(" ").presence,
          originalDate: event[:original_date].to_s, originalTime: event[:original_time].to_s,
          newDate: event[:new_date].to_s, transferId: event[:transfer_id], reason: event[:reason].presence || event[:transfer_reason].presence,
          assignments: assignment_choices(event).transform_keys(&:to_s)
        }
      end
    end

    def day_mode? = params[:mode].to_s == "days"

    def resolve_semester
      rows(@semesters).max_by { |row| [row[:start_year].to_i, row[:number].to_i] }&.dig(:id)&.to_i
    end

    def rows(result)
      result.success? ? Array(result.value!.data).map(&:deep_symbolize_keys) : []
    end

    def occurrence_rows(result, date)
      return [] unless result.success?

      data = result.value!.data
      events = Array(data["occurrences"]).filter_map do |item|
        next unless item["date"] == date.iso8601

        item.deep_symbolize_keys
      end
      notices = Array(data["transfers"]).map(&:deep_symbolize_keys)
      events.each do |event|
        if event[:state] == "holiday_makeup"
          event[:original_time] = [event[:time_slot_start_time], event[:time_slot_end_time]]
            .filter_map { |value| value.to_s[/\d{2}:\d{2}/] }.join("–")
          next
        end
        next unless event[:state] == "moved_in"

        notice = notices.find { |item| item[:id].to_s == event[:transfer_id].to_s }
        event[:original_time] = [notice&.dig(:time_slot_start_time), notice&.dig(:time_slot_end_time)]
          .filter_map { |value| value.to_s[/\d{2}:\d{2}/] }.join("–")
      end
      notices.each do |transfer|
        next unless transfer[:transfer_type] == "moved" && transfer[:original_date].to_s == date.iso8601
        times = [transfer[:time_slot_start_time], transfer[:time_slot_end_time]].map { |value| value.to_s[/\d{2}:\d{2}/] }
        slot = @time_slot_rows.find do |candidate|
          times.all? && [candidate[:start_time], candidate[:end_time]].map { |value| value.to_s[/\d{2}:\d{2}/] } == times
        end
        next unless slot

        events << transfer.merge(id: transfer[:schedule_event_id], transfer_id: transfer[:id],
                                 time_slot_id: slot[:id], state: "moved_out")
      end
      events
    end

    def catalog_rows(result, key: :id)
      rows(result).select { |row| positive_integer(row[key] || row[:id]) }
    end

    def success(data)
      Dry::Monads::Success(Resilience::Outcome::Fresh.new(data:))
    end

    def parsed_date(value)
      Date.iso8601(value.to_s)
    rescue ArgumentError
      nil
    end

    def positive_integer(value)
      number = Integer(value, exception: false)
      number if number&.positive?
    end

    def assignment_choices(event)
      teachers = Array(event[:teachers]).filter_map do |value|
        row = value.to_h.symbolize_keys
        id = positive_integer(row[:teacher_on_kafedra_id])
        next unless id

        { id: id, label: [row[:last_name], row[:first_name], row[:middle_name]].compact_blank.join(" "), detail: row[:kafedra_name] }
      end
      room_rows = [{ id: event[:room_id], number: event[:room_number], name: event[:room_name] }, *Array(event[:additional_rooms])]
      rooms = room_rows.filter_map do |value|
        row = value.to_h.symbolize_keys
        id = positive_integer(row[:id])
        next unless id

        { id: id, label: [row[:number], row[:name]].compact_blank.join(" · ") }
      end.uniq { |room| room[:id] }
      { teachers: teachers, rooms: rooms }
    end
    helper_method :assignment_choices

    def move_attributes
      raw = params.require(:event_transfer)
      values = raw.permit(:original_date, :new_date, :new_time_slot_id, :new_room_id, :reason,
                         new_teacher_on_kafedra_ids: [], new_room_ids: []).to_h.symbolize_keys
      attributes = values.except(:new_teacher_on_kafedra_ids, :new_room_ids).compact_blank.merge(transfer_type: "moved")
      { new_teacher_on_kafedra_ids: :replace_teachers, new_room_ids: :replace_rooms }.each do |field, flag|
        attributes[field] = Array(values[field]).reject(&:blank?) if values.key?(field) || raw[flag] == "1"
      end
      attributes.delete(:new_room_id) if attributes.key?(:new_room_ids)
      attributes
    end

    def swap_attributes
      params.require(:swap).permit(:source_date, :target_event_id, :target_date, :reason).to_h.symbolize_keys.compact_blank
    end

    def finish_mutation(result, success:, failure:, draft:)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      feedback = result.success? ? { notice: success } : { alert: failure, lesson_transfer_draft: draft }
      context = transfer_context
      if params[:mode] == "days"
        context = context.merge(mode: "days", month: params[:month], day_source: params[:day_source], day_target: params[:day_target]).compact_blank
        feedback.delete(:lesson_transfer_draft)
      end
      redirect_to admin_transfers_path(context), status: :see_other, flash: feedback
    end

    def transfer_context
      params.permit(:semester_id, :faculty_id, :group_semester_id, :left_date, :right_date).to_h.compact_blank
    end

    def redirect_for_session
      token_store.clear
      session[:return_to] = request.fullpath
      redirect_to root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other
    end
  end
end
