/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_Reports.gs
 * Chức năng: Thống kê báo cáo theo tuần/tháng, phân tích hiệu suất và phân biệt dữ liệu thiếu với giá trị 0.
 */

var GymAI_Reports = (function() {

  /**
   * Lấy dữ liệu báo cáo phân tích theo bộ lọc thời gian
   */
  function getReports(filters) {
    try {
      var days = filters && filters.days ? parseInt(filters.days, 10) : 30;
      var today = new Date();
      var cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - days);
      var cutoffStr = GymAI_Validation.formatLocalDate(cutoff);

      // Đọc GYM_DAILY_SUMMARY
      var summaries = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_SUMMARY);
      var filteredSummaries = summaries.filter(function(s) {
        return String(s.Date) >= cutoffStr;
      });

      // Sắp xếp tăng dần theo ngày để vẽ biểu đồ
      filteredSummaries.sort(function(a, b) {
        return new Date(a.Date).getTime() - new Date(b.Date).getTime();
      });

      var chartData = [];
      var validWeights = [];
      var totalWorkoutMinutes = 0;
      var totalWorkouts = 0;
      var totalCalories = 0;
      var daysWithFood = 0;
      var totalProtein = 0;

      for (var i = 0; i < filteredSummaries.length; i++) {
        var row = filteredSummaries[i];
        var w = row.WeightKg !== '' && row.WeightKg !== null ? parseFloat(row.WeightKg) : null;
        var cal = parseFloat(row.CaloriesConsumed) || 0;
        var prot = parseFloat(row.ProteinG) || 0;
        var wm = parseFloat(row.WorkoutMinutes) || 0;
        var wc = parseInt(row.WorkoutCount, 10) || 0;

        if (w !== null) {
          validWeights.push(w);
        }

        if (cal > 0) {
          totalCalories += cal;
          totalProtein += prot;
          daysWithFood++;
        }

        totalWorkoutMinutes += wm;
        totalWorkouts += wc;

        chartData.push({
          date: row.Date,
          weight: w, // null nếu không đo, không phải 0
          weightTrend7D: row.WeightTrend7D !== '' ? parseFloat(row.WeightTrend7D) : null,
          calories: cal,
          protein: prot,
          workoutMinutes: wm,
          readiness: row.Readiness || 70
        });
      }

      // Đọc tỷ lệ hoàn thành kế hoạch từ GYM_DAILY_PLANS
      var plans = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLANS);
      var filteredPlans = plans.filter(function(p) {
        return String(p.PlanDate) >= cutoffStr;
      });
      var completedPlans = 0;
      for (var p = 0; p < filteredPlans.length; p++) {
        if (filteredPlans[p].Status === 'completed' || filteredPlans[p].Status === 'accepted') {
          completedPlans++;
        }
      }
      var planCompletionRate = filteredPlans.length > 0 ? 
        Math.round((completedPlans / filteredPlans.length) * 100) : 0;

      // Lấy lời khuyên AI mới nhất
      var aiLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.AI_LOG);
      var latestAdvice = null;
      for (var a = aiLogs.length - 1; a >= 0; a--) {
        if (aiLogs[a].Status === 'success' && aiLogs[a].ResultJSON) {
          try {
            latestAdvice = JSON.parse(aiLogs[a].ResultJSON);
            break;
          } catch (e) {}
        }
      }

      var stats = {
        totalDaysTracked: filteredSummaries.length,
        daysWithWeight: validWeights.length,
        startWeight: validWeights.length > 0 ? validWeights[0] : null,
        currentWeight: validWeights.length > 0 ? validWeights[validWeights.length - 1] : null,
        totalWorkoutMinutes: Math.round(totalWorkoutMinutes),
        totalWorkouts: totalWorkouts,
        avgCaloriesPerTrackedDay: daysWithFood > 0 ? Math.round(totalCalories / daysWithFood) : 0,
        avgProteinPerTrackedDay: daysWithFood > 0 ? Math.round((totalProtein / daysWithFood) * 10) / 10 : 0,
        planCompletionRate: planCompletionRate,
        latestAdvice: latestAdvice
      };

      return GymAI_Validation.success({
        chartData: chartData,
        stats: stats
      });
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi lập báo cáo: ' + e.message);
    }
  }

  return {
    getReports: getReports
  };
})();

/**
 * Các API toàn cục xuất khẩu cho google.script.run
 */
function gymAIGetReports(filters) {
  return GymAI_Reports.getReports(filters);
}
