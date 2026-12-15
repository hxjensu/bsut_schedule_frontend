# frozen_string_literal: true

require "dry/container"
require "dry/auto_inject"

module ScheduleWeb
  class Container
    extend Dry::Container::Mixin
  end

  Import = Dry::AutoInject(Container)
end

ScheduleWeb::Container.register("gateways.teachers") { Gateways::Portal::TeachersGateway.new }
ScheduleWeb::Container.register("gateways.rooms")    { Gateways::Portal::RoomsGateway.new }
ScheduleWeb::Container.register("gateways.auth")     { Gateways::AuthGateway.new }
ScheduleWeb::Container.register("gateways.password") { Gateways::PasswordGateway.new }
ScheduleWeb::Container.register("gateways.admin.audit_logs") { Gateways::Admin::AuditLogsGateway.new }
ScheduleWeb::Container.register("gateways.admin.accounts") { Gateways::Admin::AccountsGateway.new }
ScheduleWeb::Container.register("gateways.admin.excel_imports") { Gateways::Admin::ExcelImportsGateway.new }
ScheduleWeb::Container.register("gateways.admin.schedule_workspace") { Gateways::Admin::ScheduleWorkspaceGateway.new }
ScheduleWeb::Container.register("gateways.admin.aggregate_schedule") { Gateways::Admin::AggregateScheduleGateway.new }
ScheduleWeb::Container.register("gateways.admin.teachers_workspace") { Gateways::Admin::TeachersWorkspaceGateway.new }
ScheduleWeb::Container.register("gateways.admin.workload") { Gateways::Admin::WorkloadGateway.new }
ScheduleWeb::Container.register("gateways.admin.notice") { Gateways::Admin::NoticeGateway.new }
ScheduleWeb::Container.register("gateways.teacher.workspace") { Gateways::Teacher::WorkspaceGateway.new }
ScheduleWeb::Container.register("gateways.teacher_schedule")    { Gateways::Portal::TeacherScheduleGateway.new }
ScheduleWeb::Container.register("gateways.admin_room_schedule") { Gateways::Admin::RoomScheduleGateway.new }
ScheduleWeb::Container.register("gateways.faculties")     { Gateways::Portal::FacultiesGateway.new }
ScheduleWeb::Container.register("gateways.groups")        { Gateways::Portal::GroupsGateway.new }
ScheduleWeb::Container.register("gateways.group_periods")  { Gateways::Portal::GroupPeriodsGateway.new }
ScheduleWeb::Container.register("gateways.group_schedule") { Gateways::Portal::GroupScheduleGateway.new }
ScheduleWeb::Container.register("gateways.group_now")      { Gateways::Portal::GroupNowGateway.new }
ScheduleWeb::Container.register("gateways.room_occupancy")  { Gateways::Portal::RoomOccupancyGateway.new }
