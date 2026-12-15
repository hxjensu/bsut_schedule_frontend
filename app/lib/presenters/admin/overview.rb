# frozen_string_literal: true

module Presenters
  module Admin
    class Overview < Base
      ACTIONS = { "create" => "Создание", "update" => "Изменение", "delete" => "Удаление" }.freeze
      ENTITIES = {
        "schedule_events" => "Занятие", "teachers" => "Преподаватель",
        "rooms" => "Аудитория", "student_groups" => "Группа",
        "teaching_assignments" => "Назначение нагрузки", "holidays" => "Нерабочий день",
        "event_transfers" => "Перенос занятия", "room_reservations" => "Бронирование аудитории",
        "teacher_time_constraints" => "Ограничение преподавателя",
        "student_group_semester_periods" => "Периоды группы-семестра",
        "student_group_semester_load" => "Нагрузка группы-семестра",
        "student_group_semesters" => "Группы-семестры",
        "curriculum_streams" => "Потоки учебного плана",
        "study_load_requirements" => "Требования нагрузки",
        "specialities" => "Специальности",
        "activity_type_period_rules" => "Правила периодов занятий",
        "schedule_recommendations" => "Рекомендации расписания",
        "notice_exports" => "Экспорт извещения",
        "faculties" => "Факультет",
        "kafedras" => "Кафедра",
        "views" => "Представление данных",
        "calendar" => "Календарь"
      }.freeze
      FIELD_LABELS = {
        "requirement" => "Требование нагрузки",
        "cascaded_assignment_ids" => "Связанные назначения",
        "cascaded_event_ids" => "Связанные занятия",
        "cascaded_event_teacher_ids" => "Связанные назначения преподавателей",
        "cascaded_room_reference_ids" => "Связанные аудитории",
        "room_id" => "Аудитория",
        "teacher_id" => "Преподаватель",
        "reserved_date" => "Дата бронирования",
        "time_slot_id" => "Временной слот",
        "subject_id" => "Предмет",
        "activity_type_id" => "Вид занятия",
        "hours_assigned" => "Часы всего",
        "hours_per_event" => "Часы за занятие",
        "day_of_week" => "День недели",
        "specific_date" => "Дата занятия",
        "new_date" => "Новая дата",
        "original_date" => "Исходная дата"
      }.freeze

      attr_reader :page, :entity_type

      def initialize(result:, page:, entity_type:, selected_id: nil)
        @page = page
        @entity_type = entity_type.to_s.strip
        @selected_id = selected_id.to_s
        super(result)
      end

      def events = Array(data).map { |row| Entities::AuditLog.new(row) }
      def empty? = !failed? && events.empty?
      def previous? = page > 1
      def next? = !failed? && events.length == 12
      def selected = events.find { |event| event.id == @selected_id }
      def entity_options = ENTITIES.map { |key, label| [label, key] }
      def action_label(event)
        action = event.action.split(".").last
        ACTIONS.fetch(action, action.tr("_", " ").capitalize)
      end
      def entity_label(event) = ENTITIES.fetch(event.entity_type, "Объект системы")
      def subject_label(event) = entity_label(event)

      def actor_label(event)
        event.user_id.present? ? "Сотрудник из каталога" : "Не указан"
      end

      def happened_at(event)
        Time.zone.parse(event.created_at)&.strftime("%d.%m.%Y, %H:%M") || "Время не указано"
      rescue ArgumentError, TypeError
        "Время не указано"
      end

      def changed_fields(event)
        before = event.before_data || {}
        after = event.after_data || {}
        (before.keys | after.keys).map { |key| FIELD_LABELS.fetch(key.to_s, "Дополнительное поле") }.uniq.sort
      end

      def sanitized_payload(event)
        redact({ before: event.before_data, after: event.after_data })
      end

      private

      def redact(value)
        case value
        when Hash
          value.to_h do |key, nested|
            normalized_key = key.to_s.gsub(/[^a-z0-9]/i, "").downcase
            sensitive = normalized_key.match?(/password|token|secret|digest|authorization|cookie|session|credential|apikey|privatekey/)
            [key, sensitive ? "[СКРЫТО]" : redact(nested)]
          end
        when Array then value.map { |nested| redact(nested) }
        else value
        end
      end
    end
  end
end
