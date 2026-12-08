export { default as DashboardView } from './presentation/DashboardView.vue'
export { useDashboardSummary } from './application/useDashboardSummary'
export type { DashboardAccountItem } from './application/useDashboardSummary'
export {
  buildTopExpenseSlices,
  calculateTodaySpendingStatus,
} from './domain/dashboardAggregator'
export {
  DASHBOARD_CHART_COLORS,
  OTHER_CATEGORY_SLICE_COLOR,
  OTHER_CATEGORY_SLICE_ID,
  OTHER_CATEGORY_SLICE_NAME,
} from './domain/dashboard.types'
export type {
  CategoryChartSlice,
  DashboardCategoryMeta,
  TodaySpendingGuard,
} from './domain/dashboard.types'
