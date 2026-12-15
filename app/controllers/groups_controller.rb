# frozen_string_literal: true

# Faculty -> course -> group -> schedule-type picker.
#
# There is no GET /public/groups collection endpoint upstream and there never
# needed to be: the portal exposes GET /public/faculties and
# GET /public/faculties/:faculty_id/groups, which is exactly the drill-down
# this page performs. (The previous "in development" stub here was written on
# the opposite assumption.)
#
# Each action renders the same scene. When Turbo asks for a frame only the
# frame is rendered; otherwise the whole page comes back with the panel
# already open, so the picker is fully usable with JavaScript disabled and
# every control stays a real link.
class GroupsController < ApplicationController
  def index
    @catalog = Presenters::FacultyCatalog.new
  end

  def faculty
    @detail = Presenters::FacultyDetail.new(faculty_id: params[:faculty_id], course: params[:course])
    @catalog = @detail.catalog

    # No group is picked yet at this step, so the panel's nested
    # schedule-types frame renders empty and fills in on the next request.
    if turbo_frame_request?
      return render partial: "groups/detail",
                    locals: { detail: @detail, periods: nil, selected_group_id: nil }
    end

    render :faculty, status: status_for(@detail)
  end

  def periods
    @periods = Presenters::GroupPeriods.new(group_semester_id: params[:group_semester_id])
    return render partial: "groups/schedules", locals: { periods: @periods } if turbo_frame_request?

    # No-JS / direct-link path: the frame's contents alone would be a bare
    # fragment, so the surrounding panel is rebuilt around it.
    @detail = Presenters::FacultyDetail.new(faculty_id: params[:faculty_id], course: params[:course])
    @catalog = @detail.catalog
    render :faculty, status: status_for(@detail)
  end

  private

  # A faculty id that is not in the catalog is a genuine 404. A catalog that
  # failed to load is not -- that is a degraded upstream, and the page says so
  # through shared/_region_error while still answering 200.
  def status_for(detail)
    return :ok if detail.catalog.failed? || detail.found?

    :not_found
  end
end
