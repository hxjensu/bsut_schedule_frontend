# frozen_string_literal: true

module Admin
  class RoomReservationsController < BaseController
    before_action :require_schedule_writer

    def index
      @reservation_draft ||= reservation_draft_from_params
      @page = positive_integer(params[:page]) || 1
      @per_page = 50
      @room_id = positive_integer(params[:room_id] || @reservation_draft&.dig(:room_id))
      @occupancy_date = parsed_date(params[:occupancy_date]) || Date.current
      @occupancy_mode = params[:occupancy_mode] == "date" ? "date" : "week"
      @room_query = params[:room_query].to_s.strip.first(120)
      @date_from = params[:date_from].to_s.presence
      @date_to = params[:date_to].to_s.presence
      @teacher_query = params[:teacher_query].to_s.strip.first(120)
      @reservations = gateway.room_reservations(access_token: token_store.access_token, room_id: @room_id, date_from: @date_from, date_to: @date_to, page: @page, per_page: @per_page)
      @rooms = gateway.rooms(access_token: token_store.access_token, page: 1, per_page: 100)
      @room_search = @room_query.length >= 3 ? gateway.search_rooms(access_token: token_store.access_token, query: @room_query) : nil
      @room_rows = @room_search&.success? ? Array(@room_search.value!.data).map(&:deep_symbolize_keys) : []
      @time_slots = gateway.time_slots(access_token: token_store.access_token)
      @room_schedule = if @room_id
                         room_schedule_gateway.occupancy(room_id: @room_id, date: @occupancy_date.iso8601, access_token: token_store.access_token, account_id: current_account.id)
      end
      @room_week = {}
      if @room_id && @occupancy_mode == "week"
        token = token_store.access_token
        account_id = current_account.id
        dates = (0..6).map { |offset| @occupancy_date.beginning_of_week + offset.days }
        @room_week[@occupancy_date] = @room_schedule
        dates.reject { |date| date == @occupancy_date }.each_slice(3) do |batch|
          batch.map do |date|
            Async::Task.current.async do
              [date, room_schedule_gateway.occupancy(room_id: @room_id, date: date.iso8601,
                access_token: token, account_id: account_id)]
            end
          end.map(&:wait).each { |date, result| @room_week[date] = result }
        end
      end
      @teacher_search = @teacher_query.length >= 3 ? gateway.search(access_token: token_store.access_token, query: @teacher_query) : nil
      @teacher_rows = @teacher_search&.success? ? Array(@teacher_search.value!.data) : []
      @edit_reservation_id = params[:edit_reservation_id].to_s
      @reservation_draft_id ||= @edit_reservation_id if @reservation_draft && @edit_reservation_id.present?
      @edit_room_query = params[:edit_room_q].to_s.strip.first(120)
      @edit_room_search = @edit_reservation_id.present? && @edit_room_query.length >= 3 ? gateway.search_rooms(access_token: token_store.access_token, query: @edit_room_query) : nil
      @edit_room_rows = @edit_room_search&.success? ? Array(@edit_room_search.value!.data).map(&:deep_symbolize_keys) : []
      @edit_teacher_query = params[:edit_teacher_q].to_s.strip.first(120)
      @edit_teacher_search = @edit_reservation_id.present? && @edit_teacher_query.length >= 3 ? gateway.search(access_token: token_store.access_token, query: @edit_teacher_query) : nil
      @edit_teacher_rows = @edit_teacher_search&.success? ? Array(@edit_teacher_search.value!.data).map(&:deep_symbolize_keys) : []
      @reservation_dependency_failures = {
        reservations: @reservations,
        rooms: @rooms,
        time_slots: @time_slots
      }.select { |_name, result| result.failure? }
      return redirect_for_session if [@reservations, @rooms, @room_search, @time_slots, @room_schedule, @teacher_search, @edit_room_search, @edit_teacher_search, *@room_week.values].compact.any? { |result| result.failure? && result.failure == :session_expired }

      @admin_react_bootstrap = room_reservation_bootstrap
    end

    def create
      result = gateway.create_room_reservation(access_token: token_store.access_token, attributes: reservation_attributes)
      return redirect_with_result(result, "Бронирование создано.") if result.success?

      render_failed_form(result, draft: reservation_attributes, message: reservation_failure_message(result), status: :unprocessable_entity)
    end

    def update
      result = gateway.update_room_reservation(access_token: token_store.access_token, id: params[:id], attributes: reservation_attributes)
      return redirect_with_result(result, "Бронирование обновлено.") if result.success?

      render_failed_form(result, draft: reservation_attributes, draft_id: params[:id], message: reservation_failure_message(result), status: :unprocessable_entity)
    end

    def destroy
      redirect_with_result(gateway.delete_room_reservation(access_token: token_store.access_token, id: params[:id]), "Бронирование удалено.")
    end

    private

    def room_reservation_bootstrap
      {
        page: "room_reservations",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        calendarTabs: admin_calendar_tabs(active: :reservations),
        context: {
          roomId: @room_id,
          occupancyDate: @occupancy_date.iso8601,
          occupancyMode: @occupancy_mode,
          roomQuery: @room_query,
          teacherQuery: @teacher_query,
          editReservationId: @edit_reservation_id.presence,
          editTeacherQuery: @edit_teacher_query,
          pageNumber: @page,
          dateFrom: @date_from,
          dateTo: @date_to
        },
        rooms: room_reservation_room_rows,
        roomSearch: @room_rows.map { |row| reservation_room_payload(row) },
        teachers: reservation_teacher_rows(@teacher_rows),
        editTeachers: reservation_teacher_rows(@edit_teacher_rows),
        timeSlots: room_reservation_slot_rows,
        reservations: room_reservation_rows,
        reservationEditors: room_reservation_editor_rows,
        occupancy: room_occupancy_payload,
        draft: (@reservation_draft || {}).to_h.transform_keys(&:to_s),
        state: {
          reservationsFailed: @reservations.failure?, roomsFailed: @rooms.failure?,
          timeSlotsFailed: @time_slots.failure?, roomSearchFailed: @room_search&.failure? || false,
          teacherSearchFailed: @teacher_search&.failure? || false,
          editTeacherSearchFailed: @edit_teacher_search&.failure? || false,
          occupancyFailed: @room_schedule&.failure? || false,
          hasRoom: @room_id.present?, hasDraft: @reservation_draft.present?,
          draftId: @reservation_draft_id
        },
        urls: {
          index: admin_room_reservations_path,
          create: admin_room_reservations_path,
          itemTemplate: "#{admin_room_reservations_path}/__id__",
          logout: session_path
        },
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def room_reservation_room_rows
      return [] if @rooms.failure?

      (Array(@rooms.value!.data).map(&:deep_symbolize_keys) + @room_rows).uniq { |row| row[:id].to_i }
        .map { |row| reservation_room_payload(row) }
    end

    def reservation_room_payload(row)
      row = row.to_h.deep_symbolize_keys
      { id: row[:id], label: room_label(row), number: row[:number], name: row[:name], building: row[:building_number] }
    end

    def reservation_teacher_rows(rows)
      Array(rows).map(&:deep_symbolize_keys).filter_map do |row|
        name = [row[:last_name], row[:first_name], row[:middle_name]].compact_blank.join(" ").presence || row[:name]
        { id: row[:id], name: name } if row[:id].present? && name.present?
      end.uniq { |row| row[:id].to_s }
    end

    def room_reservation_slot_rows
      return [] if @time_slots.failure?

      Array(@time_slots.value!.data).map(&:deep_symbolize_keys)
        .sort_by { |slot| [slot[:call_number].to_i, slot[:start_time].to_s] }
        .uniq { |slot| [slot[:call_number].to_i, slot[:start_time].to_s, slot[:end_time].to_s] }
        .map { |slot| { id: slot[:id], callNumber: slot[:call_number], startTime: slot[:start_time], endTime: slot[:end_time] } }
    end

    def room_reservation_rows
      return [] if @reservations.failure?

      Array(@reservations.value!.data).map(&:deep_symbolize_keys).map do |row|
        { id: row[:id], roomId: row[:room_id], teacherId: row[:teacher_id], teacherName: row[:teacher_name],
          date: row[:reserved_date], timeSlotId: row[:time_slot_id], purpose: row[:purpose] }
      end
    end

    def room_reservation_editor_rows
      reservation_editor_rows.map(&:deep_symbolize_keys).map do |row|
        { id: row[:id], roomId: row[:room_id], teacherId: row[:teacher_id], teacherName: row[:teacher_name],
          date: row[:reserved_date] || row[:date], timeSlotId: row[:time_slot_id], purpose: row[:purpose] }
      end
    end

    def room_occupancy_payload
      dates = @occupancy_mode == "week" ? (0..6).map { |offset| @occupancy_date.beginning_of_week + offset.days } : [@occupancy_date]
      dates.map do |date|
        result = @occupancy_mode == "week" ? @room_week[date] : @room_schedule
        { date: date.iso8601, failed: result.nil? || result.failure?,
          events: result&.success? ? Array(result.value!.data).map { |event| reservation_occupancy_event(event) } : [] }
      end
    end

    def reservation_occupancy_event(event)
      event = event.to_h.deep_symbolize_keys
      teachers = Array(event[:teachers]).map(&:deep_symbolize_keys).map do |teacher|
        [teacher[:last_name], teacher[:first_name], teacher[:middle_name]].compact_blank.join(" ")
      end.reject(&:blank?)
      { id: event[:id], date: event[:date], state: event[:state], timeSlotId: event[:time_slot_id],
        slotStartTime: event[:time_slot_start_time], slotEndTime: event[:time_slot_end_time],
        subject: event[:subject_short_name].presence || event[:subject_name].presence || (event[:state] == "reserved" ? "Бронирование" : "Занятие"),
        detail: [event[:activity_type_name], event[:group_display_name]].compact_blank.join(" · "), teachers:,
        roomId: event[:room_id], teacherId: Array(event[:teachers]).first&.dig(:id), purpose: event[:subject_name] }
    end

    def gateway = ScheduleWeb::Container["gateways.admin.teachers_workspace"]
    def room_schedule_gateway = ScheduleWeb::Container["gateways.admin_room_schedule"]
    def require_schedule_writer
      return if current_account&.staff?

      redirect_to admin_schedule_path, alert: "Недостаточно прав для управления бронированиями.", status: :see_other
    end
    def reservation_attributes
      params.require(:room_reservation).permit(:room_id, :teacher_id, :reserved_date, :time_slot_id, :purpose).to_h.symbolize_keys
    end
    def reservation_draft_from_params
      draft = params[:reservation_draft]
      return unless draft.respond_to?(:permit)

      draft.permit(:room_id, :teacher_id, :reserved_date, :time_slot_id, :purpose).to_h.symbolize_keys
    end
    def positive_integer(value)
      number = Integer(value, exception: false)
      number if number&.positive?
    end
    def parsed_date(value)
      Date.iso8601(value.to_s)
    rescue ArgumentError, TypeError
      nil
    end
    helper_method :positive_integer, :room_label
    helper_method :room_options, :time_slot_options, :teacher_options, :reservation_editor_rows
    def reservation_editor_rows
      rows = @reservations.success? ? Array(@reservations.value!.data).map(&:deep_symbolize_keys) : []
      [@room_schedule, *@room_week.values].compact.select(&:success?).each do |result|
        Array(result.value!.data).each do |item|
          event = item.deep_symbolize_keys
          next unless event[:state] == "reserved"

          teacher = Array(event[:teachers]).first.to_h.deep_symbolize_keys
          rows << { id: event[:id], room_id: event[:room_id], teacher_id: teacher[:id],
                    teacher_name: [teacher[:last_name], teacher[:first_name], teacher[:middle_name]].compact_blank.join(" "),
                    reserved_date: event[:date], time_slot_id: event[:time_slot_id], purpose: event[:subject_name] }
        end
      end
      rows.uniq { |row| row[:id].to_s }
    end
    def room_options
      (Array(@rooms.value!.data) + Array(@room_rows)).uniq { |row| row[:id].to_i }.map { |row| [[row[:number], row[:name]].compact.reject(&:blank?).join(" · ").presence || "Аудитория из каталога", row[:id]] }
    end
    def room_label(row)
      [[row[:number], row[:name]].compact.reject(&:blank?).join(" · ").presence, row[:building_number].presence].compact.join(" · ").presence || "Аудитория"
    end
    def time_slot_options
      Array(@time_slots.value!.data).map { |row| [row[:call_number].presence || [row[:start_time], row[:end_time]].compact.join("–"), row[:id]] }
    end
    def teacher_options
      @teacher_rows.map { |row| [[row[:last_name], row[:first_name], row[:middle_name]].compact.join(" ").presence || row[:name] || "Преподаватель из каталога", row[:id]] }
    end
    def redirect_for_session
      token_store.clear
      session[:return_to] = request.fullpath
      redirect_to(root_path(auth: 1), alert: t("auth.session_expired"), status: :see_other)
    end
    def redirect_with_result(result, success_message)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      flash = if result.success?
                { notice: success_message }
      elsif result.failure == :conflict
                { alert: "Комната уже занята на эту дату и время." }
      elsif result.failure == :forbidden
                { alert: "Недостаточно прав для изменения бронирований." }
      else
                { alert: "Не удалось изменить бронирование." }
      end
      room_id = positive_integer(params[:room_id] || params.dig(:room_reservation, :room_id))
      occupancy_date = parsed_date(params[:occupancy_date] || params.dig(:room_reservation, :reserved_date))
      redirect_to admin_room_reservations_path(calendar_context_params.merge(room_id: room_id, occupancy_date: occupancy_date&.iso8601,
        occupancy_mode: params[:occupancy_mode].presence, room_query: params[:room_query].presence).compact), **flash, status: :see_other
    end

    def render_failed_form(result, draft:, draft_id: nil, message:, status:)
      return redirect_for_session if result.failure? && result.failure == :session_expired

      @reservation_draft = draft
      @reservation_draft_id = draft_id
      index
      flash.now[:alert] = message
      @admin_react_bootstrap = room_reservation_bootstrap
      render :index, status:
    end

    def reservation_failure_message(result)
      case result.failure
      when :conflict then "Аудитория уже занята занятием или другим бронированием на эту дату и время. Выберите другой слот."
      when :forbidden then "Недостаточно прав для изменения бронирования."
      when :invalid_request then "Проверьте дату, комнату и временной слот."
      else "Не удалось сохранить бронирование. Проверьте данные и повторите попытку."
      end
    end
  end
end
