# frozen_string_literal: true

module Policies
  module AdminNavigation
    Item = Data.define(:key, :label, :path, :available)

    LABELS = {
      overview: "Обзор", schedule: "Расписание", aggregate_schedule: "Сводное расписание", workload: "Нагрузка",
      teachers: "Преподаватели", notice: "Извещение", resources: "Справочники",
      calendar: "Календарь", excel_imports: "Импорт из Excel", observability: "Мониторинг", accounts: "Учётные записи"
    }.freeze

    module_function

    def call(account:, routes: Rails.application.routes.url_helpers, context: {})
      return [] unless account

      role = ->(*values) { values.any? { |value| account.has_role?(value) } }
      planning = %i[semester_id faculty_id].each_with_object({}) do |key, result|
        id = Integer(context[key], exception: false)
        result[key] = id if id&.positive?
      end
      groups = Array(context[:groups]).filter_map do |value|
        id = Integer(value, exception: false)
        id if id&.positive?
      end.uniq.first(50)
      planning[:groups] = groups if groups.any?
      schedule_context = planning.merge(groups: groups.first(4)).compact_blank

      items = LABELS.filter_map do |key, label|
        allowed = case key
                  when :overview, :accounts, :observability, :excel_imports then role.call("super_admin")
                  when :resources then account.manage_references?
                  when :schedule, :aggregate_schedule then role.call("super_admin", "faculty_admin", "scheduler") || account.has_permission?("schedule.publish")
                  when :workload, :teachers then role.call("super_admin", "faculty_admin", "kafedra_admin", "scheduler")
                  when :calendar then role.call("super_admin", "faculty_admin", "scheduler")
                  when :notice then role.call("super_admin", "scheduler")
                  else role.call("super_admin", "faculty_admin", "kafedra_admin", "scheduler")
                  end
        next unless allowed

        path = {
          overview: routes.admin_overview_path,
          schedule: routes.admin_schedule_path(schedule_context),
          aggregate_schedule: routes.admin_aggregate_schedule_path(schedule_context),
          workload: routes.admin_workload_path(planning),
          teachers: routes.admin_teachers_path,
          calendar: routes.admin_operations_path(planning),
          notice: routes.admin_notice_path,
          excel_imports: routes.admin_excel_imports_path(planning.slice(:semester_id)),
          observability: routes.admin_observability_path,
          resources: routes.admin_posts_path,
          accounts: routes.admin_accounts_path
        }[key]
        Item.new(key:, label:, path:, available: path.present?)
      end
      items << Item.new(key: :teacher_cabinet, label: "Кабинет преподавателя", path: routes.teacher_workspace_path, available: true) if account.teacher?
      items
    end
  end
end
