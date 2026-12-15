import type { ScheduleCombinedReviewBootstrap, ScheduleAnalysisBootstrap, ScheduleGenerationBootstrap, ScheduleTeacherWishesBootstrap } from "./types"
import { ScheduleAnalysisPage } from "./ScheduleAnalysisPage"
import { ScheduleGenerationPage } from "./ScheduleGenerationPage"
import { ScheduleTeacherWishesPage } from "./ScheduleTeacherWishesPage"

export function ScheduleCombinedReviewPage({ bootstrap }: { bootstrap: ScheduleCombinedReviewBootstrap }) {
  const { account, navigation, review } = bootstrap
  const wishes: ScheduleTeacherWishesBootstrap | null = review.wishes ? { page: "schedule_teacher_wishes", account, navigation, ...review.wishes } : null
  const generation: ScheduleGenerationBootstrap | null = review.generation ? { page: "schedule_generation", account, navigation, ...review.generation } : null
  const analysis: ScheduleAnalysisBootstrap | null = review.analysis ? { page: "schedule_analysis", account, navigation, ...review.analysis } : null

  return <div className="schedule-combined-review">
    {wishes && <ScheduleTeacherWishesPage bootstrap={wishes} embedded />}
    {generation && <ScheduleGenerationPage bootstrap={generation} embedded />}
    {analysis && <ScheduleAnalysisPage bootstrap={analysis} embedded />}
  </div>
}
