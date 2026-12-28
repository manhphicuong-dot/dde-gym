/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_Analytics.gs
 * Chức năng: Tổng hợp chỉ số ngày (GYM_DAILY_SUMMARY), phân tích xu hướng 7 ngày, độ hoàn thiện dữ liệu và chỉ số phục hồi (Readiness).
 */

var GymAI_Analytics = (function() {

  /**
   * Tính toán và làm mới tổng hợp dữ liệu cho một ngày cụ thể (YYYY-MM-DD)
   */
  function refreshDailySummary(targetDateStr) {
    return GymAI_Validation.withLock(function() {
      var dateStr = targetDateStr || GymAI_Validation.formatLocalDate(new Date());

      // 1. Lấy dữ liệu cân đo trong ngày
      var bodyLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.BODY_LOG);
      var dayBodyLogs = bodyLogs.filter(function(r) {
        return GymAI_Validation.normalizeDateStr(r.DateTime) === dateStr;
      });

      var dayWeight = null;
      var daySleep = null;
      var daySoreness = 1;
      var dayEnergy = 3;

      if (dayBodyLogs.length > 0) {
        // Lấy bản ghi cuối cùng trong ngày
        var latestLog = dayBodyLogs[dayBodyLogs.length - 1];
        dayWeight = parseFloat(latestLog.WeightKg) || null;
        daySleep = parseFloat(latestLog.SleepHours) || null;
        daySoreness = parseInt(latestLog.MuscleSoreness, 10) || 1;
        dayEnergy = parseInt(latestLog.EnergyLevel, 10) || 3;
      }

      // 2. Tính xu hướng cân nặng 7 ngày (WeightTrend7D)
      var weightTrend7D = calculate7DayWeightTrend(bodyLogs, dateStr);

      // 3. Lấy dữ liệu dinh dưỡng trong ngày
      var foodLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.FOOD_LOG);
      var dayCalories = 0;
      var dayProtein = 0;
      var foodEntriesCount = 0;

      for (var f = 0; f < foodLogs.length; f++) {
        var flog = foodLogs[f];
        if (GymAI_Validation.normalizeDateStr(flog.DateTime) === dateStr) {
          dayCalories += parseFloat(flog.Calories) || 0;
          dayProtein += parseFloat(flog.ProteinG) || 0;
          foodEntriesCount++;
        }
      }
      dayCalories = Math.round(dayCalories);
      dayProtein = Math.round(dayProtein * 10) / 10;

      // 4. Lấy dữ liệu tập luyện trong ngày
      var workoutSessions = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_SESSIONS);
      var dayWorkoutMinutes = 0;
      var completedWorkoutsCount = 0;

      for (var w = 0; w < workoutSessions.length; w++) {
        var wSession = workoutSessions[w];
        if (String(wSession.Date) === dateStr && String(wSession.Status).toLowerCase() === 'completed') {
          dayWorkoutMinutes += parseFloat(wSession.DurationMinutes) || 0;
          completedWorkoutsCount++;
        }
      }
      dayWorkoutMinutes = Math.round(dayWorkoutMinutes);

      // 5. Tính điểm sẵn sàng tập luyện (Readiness Score 0 - 100)
      var readiness = calculateReadinessScore(daySleep, daySoreness, dayEnergy);

      // 6. Tính độ hoàn thiện dữ liệu (DataCompleteness %)
      var dataCompleteness = calculateDataCompleteness(dayWeight, foodEntriesCount, daySleep);

      var now = GymAI_Validation.formatLocalDateTime(new Date());
      var summaryRecord = {
        Date: dateStr,
        WeightKg: dayWeight !== null ? dayWeight : '',
        WeightTrend7D: weightTrend7D !== null ? weightTrend7D : '',
        CaloriesConsumed: dayCalories,
        ProteinG: dayProtein,
        WorkoutMinutes: dayWorkoutMinutes,
        WorkoutCount: completedWorkoutsCount,
        SleepHours: daySleep !== null ? daySleep : '',
        Readiness: readiness,
        DataCompleteness: dataCompleteness,
        UpdatedAt: now
      };

      // Cập nhật hoặc thêm mới vào GYM_DAILY_SUMMARY
      var summaries = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_SUMMARY);
      var existing = false;
      for (var s = 0; s < summaries.length; s++) {
        if (String(summaries[s].Date) === dateStr) {
          existing = true;
          break;
        }
      }

      if (existing) {
        GymAI_Database.updateRow(GymAI_Config.SHEETS.DAILY_SUMMARY, 'Date', dateStr, summaryRecord);
      } else {
        GymAI_Database.appendRow(GymAI_Config.SHEETS.DAILY_SUMMARY, summaryRecord);
      }

      return GymAI_Validation.success(summaryRecord);
    });
  }

  /**
   * Tính trung bình trượt cân nặng 7 ngày so với 7 ngày trước đó
   */
  function calculate7DayWeightTrend(bodyLogs, referenceDateStr) {
    if (!bodyLogs || bodyLogs.length === 0) return null;
    var refDate = new Date(referenceDateStr);
    if (isNaN(refDate.getTime())) refDate = new Date();

    var d7Start = new Date(refDate);
    d7Start.setDate(d7Start.getDate() - 6);

    var d14Start = new Date(refDate);
    d14Start.setDate(d14Start.getDate() - 13);
    var d14End = new Date(refDate);
    d14End.setDate(d14End.getDate() - 7);

    var last7DaysWeights = [];
    var prev7DaysWeights = [];

    for (var i = 0; i < bodyLogs.length; i++) {
      var log = bodyLogs[i];
      var logDate = new Date(GymAI_Validation.normalizeDateStr(log.DateTime));
      var w = parseFloat(log.WeightKg);
      if (isNaN(w)) continue;

      if (logDate >= d7Start && logDate <= refDate) {
        last7DaysWeights.push(w);
      } else if (logDate >= d14Start && logDate <= d14End) {
        prev7DaysWeights.push(w);
      }
    }

    if (last7DaysWeights.length === 0) return null;
    var avgLast7 = last7DaysWeights.reduce(function(a, b) { return a + b; }, 0) / last7DaysWeights.length;

    if (prev7DaysWeights.length === 0) {
      return Math.round(avgLast7 * 100) / 100; // Chưa có tuần trước, lấy trung bình tuần này
    }

    var avgPrev7 = prev7DaysWeights.reduce(function(a, b) { return a + b; }, 0) / prev7DaysWeights.length;
    var diff = avgLast7 - avgPrev7;
    return Math.round(diff * 100) / 100;
  }

  /**
   * Tính điểm hồi phục Readiness (0 - 100)
   */
  function calculateReadinessScore(sleepHours, muscleSoreness, energyLevel) {
    var score = 70; // Mặc định bình thường
    if (sleepHours !== null) {
      if (sleepHours >= 7 && sleepHours <= 9) score += 15;
      else if (sleepHours >= 6) score += 5;
      else score -= 15;
    }
    // Đau mỏi: 1 (rất ít) -> 5 (rất đau)
    score -= (muscleSoreness - 1) * 8;
    // Năng lượng: 1 (kiệt sức) -> 5 (tràn đầy)
    score += (energyLevel - 3) * 6;

    if (score > 100) score = 100;
    if (score < 10) score = 10;
    return Math.round(score);
  }

  /**
   * Tính tỷ lệ hoàn thành nhật ký trong ngày (%)
   */
  function calculateDataCompleteness(weight, foodCount, sleep) {
    var points = 0;
    if (weight !== null) points += 35;
    if (foodCount >= 3) points += 45;
    else if (foodCount > 0) points += 20;
    if (sleep !== null) points += 20;
    return points;
  }

  return {
    refreshDailySummary: refreshDailySummary
  };
})();

/**
 * API toàn cục làm mới tổng hợp ngày
 */
function gymAIRefreshDailySummary(date) {
  return GymAI_Analytics.refreshDailySummary(date);
}
