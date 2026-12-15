# frozen_string_literal: true

Rails.application.routes.draw do
  get "up" => "rails/health#show", as: :rails_health_check
  get "readyz" => "health#readyz"
  get "metrics" => "metrics#show"
  root "home#index"

  post   "session" => "sessions#create"
  delete "session" => "sessions#destroy"
  post   "consent" => "consents#create"
  get "password" => "passwords/edit#show", as: :password
  post "password" => "passwords/update#create"

  namespace :admin do
    root "schedules/show#show"
    get "overview" => "overview#show", as: :overview
    get "operations/weeks" => "week_calendar#index", as: :week_calendar
    patch "operations/weeks" => "week_calendar#update"
      get "operations" => "period_settings/show#show", as: :operations
      get "operations/semesters" => "semesters#index", as: :semesters
      post "operations/semesters" => "semesters#create"
    get "observability" => "observability#show", as: :observability
    get "excel_imports" => "excel_imports#index", as: :excel_imports
    get "excel_imports/refresh" => "excel_imports#refresh", as: :refresh_excel_imports
    post "excel_imports" => "excel_imports#create"
    delete "excel_imports/:id" => "excel_imports#destroy", as: :excel_import
      get "accounts" => "accounts#index", as: :accounts
      get "accounts/search" => "accounts#search", as: :accounts_search
      post "accounts" => "accounts#create"
      patch "accounts/:id" => "accounts#update", as: :account
    get "posts" => "resources/posts#index", as: :posts
    post "posts" => "resources/posts#create"
    patch "posts/:id" => "resources/posts#update", as: :post
    delete "posts/:id" => "resources/posts#destroy"
    get "faculties" => "resources/academic_catalogs#index", defaults: { resource_key: "faculties" }, as: :faculties
    post "faculties" => "resources/academic_catalogs#create", defaults: { resource_key: "faculties" }
    patch "faculties/:id" => "resources/academic_catalogs#update", defaults: { resource_key: "faculties" }, as: :faculty
    delete "faculties/:id" => "resources/academic_catalogs#destroy", defaults: { resource_key: "faculties" }
    get "kafedras" => "resources/academic_catalogs#index", defaults: { resource_key: "kafedras" }, as: :kafedras
    post "kafedras" => "resources/academic_catalogs#create", defaults: { resource_key: "kafedras" }
    patch "kafedras/:id" => "resources/academic_catalogs#update", defaults: { resource_key: "kafedras" }, as: :kafedra
    delete "kafedras/:id" => "resources/academic_catalogs#destroy", defaults: { resource_key: "kafedras" }
    get "specialities" => "resources/academic_catalogs#index", defaults: { resource_key: "specialities" }, as: :specialities
    post "specialities" => "resources/academic_catalogs#create", defaults: { resource_key: "specialities" }
    patch "specialities/:id" => "resources/academic_catalogs#update", defaults: { resource_key: "specialities" }, as: :speciality
    delete "specialities/:id" => "resources/academic_catalogs#destroy", defaults: { resource_key: "specialities" }
    get "academic_titles" => "resources/posts#index", defaults: { resource_key: "academic_titles" }, as: :academic_titles
    post "academic_titles" => "resources/posts#create", defaults: { resource_key: "academic_titles" }
    patch "academic_titles/:id" => "resources/posts#update", defaults: { resource_key: "academic_titles" }, as: :academic_title
    delete "academic_titles/:id" => "resources/posts#destroy", defaults: { resource_key: "academic_titles" }
    get "academic_degrees" => "resources/posts#index", defaults: { resource_key: "academic_degrees" }, as: :academic_degrees
    post "academic_degrees" => "resources/posts#create", defaults: { resource_key: "academic_degrees" }
    patch "academic_degrees/:id" => "resources/posts#update", defaults: { resource_key: "academic_degrees" }, as: :academic_degree
    delete "academic_degrees/:id" => "resources/posts#destroy", defaults: { resource_key: "academic_degrees" }
    get "activity_types" => "resources/posts#index", defaults: { resource_key: "activity_types" }, as: :activity_types
    post "activity_types" => "resources/posts#create", defaults: { resource_key: "activity_types" }
    patch "activity_types/:id" => "resources/posts#update", defaults: { resource_key: "activity_types" }, as: :activity_type
    delete "activity_types/:id" => "resources/posts#destroy", defaults: { resource_key: "activity_types" }
    get "building_types" => "resources/posts#index", defaults: { resource_key: "building_types" }, as: :building_types
    post "building_types" => "resources/posts#create", defaults: { resource_key: "building_types" }
    patch "building_types/:id" => "resources/posts#update", defaults: { resource_key: "building_types" }, as: :building_type
    delete "building_types/:id" => "resources/posts#destroy", defaults: { resource_key: "building_types" }
    get "subjects" => "resources/posts#index", defaults: { resource_key: "subjects" }, as: :subjects
    post "subjects" => "resources/posts#create", defaults: { resource_key: "subjects" }
    patch "subjects/:id" => "resources/posts#update", defaults: { resource_key: "subjects" }, as: :subject
    delete "subjects/:id" => "resources/posts#destroy", defaults: { resource_key: "subjects" }
    get "time_slots" => "resources/posts#index", defaults: { resource_key: "time_slots" }, as: :time_slots
    post "time_slots" => "resources/posts#create", defaults: { resource_key: "time_slots" }
    patch "time_slots/:id" => "resources/posts#update", defaults: { resource_key: "time_slots" }, as: :time_slot
    delete "time_slots/:id" => "resources/posts#destroy", defaults: { resource_key: "time_slots" }
    get "week_types" => "resources/posts#index", defaults: { resource_key: "week_types" }, as: :week_types
    post "week_types" => "resources/posts#create", defaults: { resource_key: "week_types" }
    patch "week_types/:id" => "resources/posts#update", defaults: { resource_key: "week_types" }, as: :week_type
    delete "week_types/:id" => "resources/posts#destroy", defaults: { resource_key: "week_types" }
    get "buildings" => "resources/buildings#index", as: :buildings
    post "buildings" => "resources/buildings#create"
    patch "buildings/:id" => "resources/buildings#update", as: :building
    delete "buildings/:id" => "resources/buildings#destroy"
    get "rooms" => "resources/rooms#index", as: :rooms
    post "rooms" => "resources/rooms#create"
    patch "rooms/:id" => "resources/rooms#update", as: :room
    delete "rooms/:id" => "resources/rooms#destroy"
    get "room_types" => "resources/room_types#index", as: :room_types
    post "room_types" => "resources/room_types#create"
    patch "room_types/:id" => "resources/room_types#update", as: :room_type
    delete "room_types/:id" => "resources/room_types#destroy"
    get "room_reservations" => "room_reservations#index", as: :room_reservations
    post "room_reservations" => "room_reservations#create"
    patch "room_reservations/:id" => "room_reservations#update", as: :room_reservation
    delete "room_reservations/:id" => "room_reservations#destroy"
    get "holidays" => "holidays#index", as: :holidays
    post "holidays" => "holidays#create"
    patch "holidays/:id" => "holidays#update"
    delete "holidays/:id" => "holidays#destroy", as: :holiday
    get "weekday_transfers" => "weekday_transfers#index", as: :weekday_transfers
    post "weekday_transfers" => "weekday_transfers#create"
    delete "weekday_transfers/:id" => "weekday_transfers#destroy", as: :weekday_transfer
    get "transfers" => "lesson_transfers#show", as: :transfers
    get "lesson_transfers" => "lesson_transfers#show", as: :lesson_transfers
    get "lesson_transfers/assignment_candidates" => "lesson_transfers#assignment_candidates", as: :lesson_transfer_assignment_candidates
    post "lesson_transfers/move" => "lesson_transfers#move", as: :lesson_transfer_move
    post "lesson_transfers/cancel" => "lesson_transfers#cancel", as: :lesson_transfer_cancel
    post "lesson_transfers/batch" => "lesson_transfers#batch", as: :lesson_transfer_batch
    post "lesson_transfers/swap" => "lesson_transfers#swap", as: :lesson_transfer_swap
    delete "lesson_transfers/:id/revert" => "lesson_transfers#revert", as: :lesson_transfer_revert
    get "student_groups" => "student_groups#index", as: :student_groups
    post "student_groups" => "student_groups#create"
    patch "student_groups/:id" => "student_groups#update", as: :student_group
    delete "student_groups/:id" => "student_groups#destroy"
    get "student_groups/:id/semesters" => "student_groups#semesters", as: :student_group_semesters
    patch "student_group_semesters/:id" => "student_groups#update_semester", as: :student_group_semester
    get "operations/periods" => "period_settings/show#show"
    post "operations/periods" => "period_settings/periods#create", as: :operation_periods
    post "operations/periods/batch" => "period_settings/periods#bulk_create", as: :batch_operation_periods
    delete "operations/periods/:period_id" => "period_settings/periods#destroy", as: :operation_period
    get "schedule" => "schedules/show#show", as: :schedule
    get "schedule/conflicts" => "schedules/show#conflicts", as: :schedule_conflicts
    post "schedule/generations" => "schedules/generations#create", as: :schedule_generations
    get "schedule/generations/:run_id/progress" => "schedules/generations#progress", as: :schedule_generation_progress
    post "schedule/generations/:run_id/cancel" => "schedules/generations#cancel", as: :schedule_generation_cancel
    post "schedule/generations/:run_id/publish" => "schedules/generations#publish", as: :schedule_generation_publish
    patch "schedule/generations/:run_id/proposals/:proposal_key" => "schedules/generations#update_proposal", as: :schedule_generation_proposal
    patch "schedule/generations/:run_id/unplaced/:requirement_key/:ordinal/:subgroup" => "schedules/generations#place_unplaced_lesson", as: :schedule_generation_unplaced_lesson
    patch "schedule/generations/:run_id/existing_events/:event_id" => "schedules/generations#stage_existing_event_edit", as: :schedule_generation_existing_event
    patch "schedule/generations/:run_id/dated_events/:event_id" => "schedules/generations#stage_dated_event_edit", as: :schedule_generation_dated_event
    patch "schedule/teacher_wishes/:wish_id" => "schedules/teacher_wishes#update", as: :schedule_teacher_wish
    get "aggregate_schedule" => "aggregate_schedules#show", as: :aggregate_schedule
    post "schedule/placements" => "placements/create#create", as: :schedule_placement
    get "schedule/planner_catalog" => "schedules/planner#catalog", as: :schedule_planner_catalog
    post "schedule/planner" => "schedules/planner#create", as: :schedule_planner
    post "schedule/events" => "schedules/events#create", as: :schedule_events
    patch "schedule/events/:event_id" => "schedules/update#update", as: :schedule_event
    post "schedule/events/:event_id/transfers" => "schedules/transfers#create", as: :schedule_event_transfers
    post "schedule/events/:event_id/swap" => "schedules/swaps#create", as: :schedule_event_swap
    delete "schedule/events/:event_id" => "schedules/events#destroy"
    get "teachers" => "teachers/show#show", as: :teachers
    post "teachers" => "teachers/create#create"
    patch "teachers/:teacher_id" => "teachers/update#update", as: :teacher
    post "teachers/:teacher_id/departments" => "teachers/departments/create#create", as: :teacher_departments
    delete "teachers/:teacher_id/departments/:membership_id" => "teachers/departments/destroy#destroy", as: :teacher_department
    post "teachers/:teacher_id/constraints/toggle" => "teachers/constraints/toggle#create", as: :teacher_constraint_toggle
    get "workload" => "workload/show#show", as: :workload
    post "workload/records" => "workload/records/create#create", as: :workload_records
    patch "workload/records/:requirement_id" => "workload/records/update#update", as: :workload_record
    delete "workload/records/:requirement_id" => "workload/records/destroy#destroy"
    post "workload/assignments" => "workload/assignments/save#create", as: :workload_assignments
    post "workload/teacher_wishes" => "workload/teacher_wishes#create", as: :workload_teacher_wishes
    get "notice" => "notice/show#show", as: :notice
    post "notice/export" => "notice/exports#create", as: :notice_export
    post "notice/export_batch" => "notice/exports#create_batch", as: :notice_export_batch
    get "notice/exports/:job_id" => "notice/exports#show", as: :notice_export_status,
        constraints: { job_id: /[0-9a-f-]{36}/ }
  end

  get "cabinet" => "teacher/workspace#show", as: :teacher_workspace
  post "cabinet/reservations" => "teacher/workspace#create_reservation", as: :teacher_room_reservations
  delete "cabinet/reservations/:id" => "teacher/workspace#destroy_reservation", as: :teacher_room_reservation
  post "cabinet/wishes" => "teacher/workspace#create_wish", as: :teacher_schedule_wishes

  get "room"    => "rooms#index",    as: :room
  get "room/occupancy" => "room_occupancy#show", as: :room_occupancy
  get "room/:id"    => "rooms#show",    as: :room_detail
  get "teacher" => "teachers#index", as: :teacher
  get "teacher/:id" => "teachers#show", as: :teacher_detail, constraints: { id: /\d+/ }
  # The picker drills down faculty -> course -> group -> schedule type. Each
  # network moment gets its own URL so the panel works as a lazy Turbo Frame
  # with JS and as an ordinary page navigation without it.
  get "group"   => "groups#index",   as: :group
  get "group/:faculty_id" => "groups#faculty", as: :group_faculty, constraints: { faculty_id: /\d+/ }
  get "group/:faculty_id/groups/:group_semester_id/periods" => "groups#periods",
      as: :group_periods, constraints: { faculty_id: /\d+/, group_semester_id: /\d+/ }

  # The picker's destination. The group-semester is a query parameter rather
  # than a path segment because week/day/subgroup are too, and every one of
  # them is a view state the visitor can change from the page itself.
  get "schedule" => "schedules#show", as: :schedule

  # Static instructional content -- the only public page with no upstream call.
  get "guide" => "guides#index", as: :guide
end
