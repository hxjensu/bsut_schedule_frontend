# Public schedule read batch

This Rails batch adds an explicit `mode=day&date=YYYY-MM-DD` view for the existing public group (`/schedule?group=...`) and teacher (`/teacher/:id`) schedule pages. Week mode remains the default and keeps the existing table structure; day mode narrows the same upstream occurrence response to one selected date and exposes a shareable GET URL.

It also adds the Rails seam and public page route for multi-room daily occupancy at `/room/occupancy`. The gateway targets the approved `GET /public/schedule/rooms?room_ids[]=...&date=...` contract and deliberately renders the upstream-unavailable state while the current API checkout has no such public route. The API batch must add the public route, date validation, room/event/reservation expansion and the plain response serializer before this page can show occupancy or free-day results. Rails does not fall back to the authenticated admin endpoint or reinterpret a missing route as an empty day.

The public room index is now reachable without authentication so the occupancy page is discoverable. Individual `/room/:id` records remain staff-gated because their existing weekly read path uses the authenticated admin endpoint.

Administrator Schedule now marks its outer Turbo frame with `data-turbo-action="advance"`, so context links targeting that frame advance browser history and preserve selected group context in the displayed URL.

Source checks in this worktree are limited by the missing pinned Ruby `ruby-3.4.7`; run `bin/rails zeitwerk:check`, route rendering and browser read verification in the normal Rails container after the API route is available.
