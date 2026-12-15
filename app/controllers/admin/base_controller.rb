# frozen_string_literal: true

require "uri"

module Admin
  class BaseController < ApplicationController
    EDITABLE_REFERENCE_RESOURCES = %w[
      posts academic_titles academic_degrees subjects activity_types time_slots week_types
      rooms room_types buildings building_types
    ].freeze
    layout "admin"

    before_action :require_account
    before_action :ensure_fresh_token
    before_action :require_staff_account
    before_action :disable_admin_caching
    before_action :capture_admin_return_path
    before_action :remember_calendar_context

    helper_method :admin_navigation, :admin_nav_active?, :role_label, :admin_return_path,
                  :admin_monitoring_links, :requested_admin_semester_id, :calendar_context_params

    private

    def require_staff_account
      return if current_account&.staff?

      redirect_to root_path, alert: t("admin.access_denied"), status: :see_other
    end

    def disable_admin_caching
      response.headers["Cache-Control"] = "no-store, private"
      response.headers["Pragma"] = "no-cache"
    end

    def capture_admin_return_path
      return unless request.get? && request.referer.present?
      return if request.referer.include?("/admin")

      uri = URI.parse(request.referer)
      return unless uri.host.blank? || uri.host == request.host

      candidate = uri.request_uri.to_s
      session[:admin_return_to] = candidate if candidate.match?(%r{\A/(?![/\\])[^\r\n\\]*\z})
    rescue URI::InvalidURIError
      nil
    end

    def admin_return_path
      candidate = session[:admin_return_to].to_s
      candidate.match?(%r{\A/(?![/\\])[^\r\n\\]*\z}) ? candidate : root_path
    end

    def admin_navigation
      @admin_navigation ||= Policies::AdminNavigation.call(
        account: current_account,
        context: params.permit(:semester_id, :faculty_id, groups: []).to_h.symbolize_keys
      )
    end

    def mount_react_reference_page(title:, singular:, resource_key:, form_key:, rows:, fields:, index_path:, failed:, page: 1, page_size: 50, has_next: false, query: "", can_edit: nil, can_create: nil, can_delete: nil)
      @admin_react_bootstrap = {
        page: "resources",
        account: { email: current_account.email, role: current_account.role, roleLabel: role_label(current_account.role) },
        navigation: admin_navigation.map { |item| item.to_h.transform_keys(&:to_s) },
        title:, singular:, resourceKey: resource_key, formKey: form_key,
        rows: Array(rows).map { |row| row.to_h.transform_keys(&:to_s) },
        fields:, query:, pageNumber: page, pageSize: page_size, hasNext: has_next, failed:,
        state: {
          canEdit: reference_edit_allowed?(resource_key) && (can_edit.nil? || can_edit),
          canCreate: reference_edit_allowed?(resource_key) && (can_create.nil? || can_create),
          canDelete: reference_edit_allowed?(resource_key) && (can_delete.nil? || can_delete)
        },
        urls: { index: index_path, create: index_path, itemTemplate: "#{index_path}/__id__", logout: session_path },
        catalogLinks: admin_catalog_links,
        feedback: { notice: flash[:notice], alert: flash[:alert] }
      }
    end

    def admin_catalog_links
      links = [
        { label: "Факультеты", path: admin_faculties_path, section: "Учебная структура" },
        { label: "Кафедры", path: admin_kafedras_path, section: "Учебная структура" },
        { label: "Специальности", path: admin_specialities_path, section: "Учебная структура" },
        { label: "Учебные группы", path: admin_student_groups_path, section: "Учебная структура" },
        { label: "Должности", path: admin_posts_path, section: "Сотрудники" },
        { label: "Учёные звания", path: admin_academic_titles_path, section: "Сотрудники" },
        { label: "Учёные степени", path: admin_academic_degrees_path, section: "Сотрудники" },
        { label: "Дисциплины", path: admin_subjects_path, section: "Обучение" },
        { label: "Виды занятий", path: admin_activity_types_path, section: "Обучение" },
        { label: "Временные слоты", path: admin_time_slots_path, section: "Обучение" },
        { label: "Типы недели", path: admin_week_types_path, section: "Обучение" },
        { label: "Типы зданий", path: admin_building_types_path, section: "Помещения" },
        { label: "Здания", path: admin_buildings_path, section: "Помещения" },
        { label: "Аудитории", path: admin_rooms_path, section: "Помещения" },
        { label: "Типы аудиторий", path: admin_room_types_path, section: "Помещения" }
      ]
      return links if current_account&.has_role?("super_admin")

      links.select { |link| %w[Должности Учёные звания Учёные степени Дисциплины Виды занятий Временные слоты Типы недели Типы зданий Здания Аудитории Типы аудиторий].include?(link[:label]) }
    end

    def reference_edit_allowed?(resource_key)
      current_account&.has_role?("super_admin") ||
        (current_account&.manage_references? && EDITABLE_REFERENCE_RESOURCES.include?(resource_key.to_s))
    end

    def admin_calendar_tabs(active:)
      context = calendar_context_params
      [
        ["periods", "Периоды", admin_operations_path(context)],
        ["weeks", "Недели", admin_week_calendar_path(context)],
        ["semesters", "Семестры", admin_semesters_path(context)],
        ["reservations", "Бронирования аудиторий", admin_room_reservations_path(context)],
        ["holidays", "Нерабочие дни", admin_holidays_path(context)],
        ["transfers", "Переносы", admin_transfers_path(context.merge(mode: "days"))]
      ].map { |key, label, path| { key:, label:, path:, active: key == active.to_s } }
    end

    def admin_nav_active?(item)
      (item.key == :overview && controller_path == "admin/overview") ||
        (item.key == :schedule && controller_path.start_with?("admin/schedules", "admin/placements")) ||
        (item.key == :aggregate_schedule && controller_path == "admin/aggregate_schedules") ||
        (item.key == :teachers && controller_path.start_with?("admin/teachers")) ||
        (item.key == :workload && controller_path.start_with?("admin/workload/")) ||
        (item.key == :notice && controller_path == "admin/notice/show") ||
        (item.key == :calendar && (controller_path.start_with?("admin/operations") ||
            controller_path.start_with?("admin/week_calendar", "admin/period_settings", "admin/semesters", "admin/holidays", "admin/weekday_transfers", "admin/lesson_transfers", "admin/room_reservations"))) ||
        (item.key == :excel_imports && controller_path == "admin/excel_imports") ||
        (item.key == :observability && controller_path == "admin/observability") ||
        (item.key == :accounts && controller_path.start_with?("admin/accounts")) ||
        (item.key == :resources && controller_path.start_with?("admin/resources"))
    end

    def role_label(role)
      I18n.t("admin.roles.#{role}", default: I18n.t("admin.roles.unknown"))
    end

    def admin_monitoring_links
      return [] unless current_account&.role == "super_admin"

      @admin_monitoring_links ||= [
        ["grafana", "Grafana", ENV.fetch("OBSERVABILITY_GRAFANA_URL", "http://localhost:3001")],
        ["prometheus", "Prometheus", ENV.fetch("OBSERVABILITY_PROMETHEUS_URL", "http://localhost:9090")],
        ["loki", "Loki", ENV.fetch("OBSERVABILITY_LOKI_URL", "http://localhost:3100")]
      ].filter_map do |key, label, value|
        uri = URI.parse(value.to_s.strip)
        next unless %w[http https].include?(uri.scheme) && uri.host.present?

        { key:, label:, url: uri.to_s }
      rescue URI::InvalidURIError
        nil
      end
    end

    def requested_admin_semester_id
      requested = Integer(params[:semester_id], exception: false)
      session[:admin_semester_id] = requested if requested&.positive?
      remembered = Integer(session[:admin_semester_id], exception: false)
      remembered if remembered&.positive?
    end

    def remember_admin_semester_id(value)
      semester_id = Integer(value, exception: false)
      session[:admin_semester_id] = semester_id if semester_id&.positive?
    end

    def resolve_admin_semester(rows)
      semesters = Array(rows)
      remembered = requested_admin_semester_id
      selected = semesters.find { |semester| semester[:id].to_i == remembered }
      selected ||= semesters.find do |semester|
        semester[:start_year].to_i == academic_start_year && semester[:number].to_i == current_semester_number
      end
      selected ||= semesters.max_by { |semester| [semester[:start_year].to_i, semester[:number].to_i] }
      remember_admin_semester_id(selected&.dig(:id))
      selected&.dig(:id)&.to_i
    end

    def academic_start_year = Date.current.month >= 9 ? Date.current.year : Date.current.year - 1
    def current_semester_number = Date.current.month.between?(2, 8) ? 2 : 1

    def remember_calendar_context
      selected = params.permit(:semester_id, :faculty_id, :group_id, :group_semester_id).to_h.compact_blank
      session[:admin_calendar_context] = selected if selected.present?
    end

    def calendar_context_params
      session.fetch(:admin_calendar_context, {}).slice("semester_id", "faculty_id", "group_id", "group_semester_id").compact_blank.symbolize_keys
    end
  end
end
