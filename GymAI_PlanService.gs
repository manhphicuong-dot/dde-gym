/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_PlanService.gs
 * Chức năng: Quản lý kế hoạch tập luyện và dinh dưỡng hàng ngày (GYM_DAILY_PLANS).
 */

var GymAI_PlanService = (function() {

  /**
   * Lấy kế hoạch tập luyện và dinh dưỡng của một ngày
   */
  function getDailyPlan(targetDateStr) {
    try {
      var dateStr = targetDateStr || GymAI_Validation.formatLocalDate(new Date());
      var plans = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLANS);

      var matched = null;
      for (var i = plans.length - 1; i >= 0; i--) {
        if (String(plans[i].PlanDate) === dateStr) {
          matched = plans[i];
          break;
        }
      }

      if (!matched) {
        return GymAI_Validation.success(null, { message: 'Chưa có kế hoạch cho ngày ' + dateStr });
      }

      // Parse JSON bài tập
      var exercisePlan = [];
      try {
        if (matched.ExercisePlanJSON) {
          exercisePlan = typeof matched.ExercisePlanJSON === 'string' ? 
            JSON.parse(matched.ExercisePlanJSON) : matched.ExercisePlanJSON;
        }
      } catch (e) {
        exercisePlan = [];
      }

      var planData = {
        PlanID: matched.PlanID,
        PlanDate: matched.PlanDate,
        CreatedAt: matched.CreatedAt,
        Source: matched.Source,
        Goal: matched.Goal,
        WorkoutType: matched.WorkoutType,
        ExercisePlan: exercisePlan,
        CalorieTarget: matched.CalorieTarget,
        ProteinTargetG: matched.ProteinTargetG,
        RecoveryAdvice: matched.RecoveryAdvice,
        Status: matched.Status,
        AcceptedAt: matched.AcceptedAt,
        CompletedAt: matched.CompletedAt
      };

      return GymAI_Validation.success(planData);
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi tải kế hoạch ngày: ' + e.message);
    }
  }

  /**
   * Lưu kế hoạch mới do AI hoặc người dùng tạo
   */
  function saveDailyPlan(planData) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!planData || !planData.PlanDate) {
          throw new Error('Dữ liệu kế hoạch không hợp lệ.');
        }

        var planId = GymAI_Validation.generateId('PLAN');
        var now = GymAI_Validation.formatLocalDateTime(new Date());
        var exercisePlanJSON = '';

        if (typeof planData.ExercisePlan === 'string') {
          exercisePlanJSON = planData.ExercisePlan;
        } else if (Array.isArray(planData.ExercisePlan) || typeof planData.ExercisePlan === 'object') {
          exercisePlanJSON = JSON.stringify(planData.ExercisePlan);
        }

        var newPlan = {
          PlanID: planId,
          PlanDate: planData.PlanDate,
          CreatedAt: now,
          Source: planData.Source || 'AI',
          Goal: planData.Goal || 'fat_loss',
          WorkoutType: planData.WorkoutType || 'Resistance Training',
          ExercisePlanJSON: exercisePlanJSON,
          CalorieTarget: planData.CalorieTarget || 1800,
          ProteinTargetG: planData.ProteinTargetG || 130,
          RecoveryAdvice: planData.RecoveryAdvice || 'Nghỉ ngơi và uống đủ nước.',
          Status: planData.Status || 'planned',
          AcceptedAt: '',
          CompletedAt: ''
        };

        GymAI_Database.appendRow(GymAI_Config.SHEETS.DAILY_PLANS, newPlan);
        return GymAI_Validation.success(newPlan, { message: 'Đã lưu kế hoạch thành công.' });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi lưu kế hoạch: ' + e.message);
      }
    });
  }

  /**
   * Người dùng chấp nhận kế hoạch
   */
  function acceptPlan(planId) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!planId) throw new Error('Thiếu PlanID.');
        var now = GymAI_Validation.formatLocalDateTime(new Date());

        GymAI_Database.updateRow(GymAI_Config.SHEETS.DAILY_PLANS, 'PlanID', planId, {
          Status: 'accepted',
          AcceptedAt: now
        });

        return GymAI_Validation.success({ PlanID: planId, Status: 'accepted' }, { message: 'Đã chấp nhận kế hoạch.' });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi chấp nhận kế hoạch: ' + e.message);
      }
    });
  }

  /**
   * Lấy kế hoạch cả tuần (7 ngày) tính từ Thứ Hai của tuần hoặc ngày chỉ định
   */
  function getWeeklyPlan(startDateStr) {
    try {
      var start;
      if (startDateStr) {
        start = new Date(startDateStr);
      } else {
        var now = new Date();
        var dayOfWeek = now.getDay(); // 0 là Chủ Nhật, 1 là Thứ Hai
        var diffToMonday = (dayOfWeek === 0 ? -6 : 1) - dayOfWeek;
        start = new Date(now);
        start.setDate(now.getDate() + diffToMonday);
      }

      var dayNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      var days = [];
      var dateMap = {};

      for (var i = 0; i < 7; i++) {
        var d = new Date(start);
        d.setDate(start.getDate() + i);
        var dateFormatted = GymAI_Validation.formatLocalDate(d);
        var dayObj = {
          date: dateFormatted,
          dayOfWeek: dayNames[d.getDay()],
          isToday: dateFormatted === GymAI_Validation.formatLocalDate(new Date()),
          plan: null
        };
        days.push(dayObj);
        dateMap[dateFormatted] = dayObj;
      }

      var allPlans = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLANS);
      for (var p = 0; p < allPlans.length; p++) {
        var item = allPlans[p];
        var pDate = String(item.PlanDate).substring(0, 10);
        if (dateMap[pDate]) {
          var exercises = [];
          try {
            if (item.ExercisePlanJSON) {
              exercises = typeof item.ExercisePlanJSON === 'string' ? 
                JSON.parse(item.ExercisePlanJSON) : item.ExercisePlanJSON;
            }
          } catch (e) {}

          dateMap[pDate].plan = {
            PlanID: item.PlanID,
            PlanDate: pDate,
            Source: item.Source,
            Goal: item.Goal,
            WorkoutType: item.WorkoutType,
            ExercisePlan: exercises,
            CalorieTarget: item.CalorieTarget,
            ProteinTargetG: item.ProteinTargetG,
            RecoveryAdvice: item.RecoveryAdvice,
            Status: item.Status,
            AcceptedAt: item.AcceptedAt,
            CompletedAt: item.CompletedAt
          };
        }
      }

      return GymAI_Validation.success({
        startDate: days[0].date,
        endDate: days[6].date,
        days: days
      });
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi tải lịch tập tuần: ' + e.message);
    }
  }

  /**
   * Lưu hoặc cập nhật hàng loạt kế hoạch cho 7 ngày trong tuần
   */
  function saveWeeklyPlanBatch(dailyPlansArray) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!Array.isArray(dailyPlansArray) || dailyPlansArray.length === 0) {
          throw new Error('Dữ liệu kế hoạch tuần không hợp lệ.');
        }

        var existingPlans = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLANS);
        var existingMap = {};
        for (var e = 0; e < existingPlans.length; e++) {
          existingMap[String(existingPlans[e].PlanDate).substring(0, 10)] = existingPlans[e];
        }

        var savedPlans = [];
        var now = GymAI_Validation.formatLocalDateTime(new Date());

        for (var i = 0; i < dailyPlansArray.length; i++) {
          var dp = dailyPlansArray[i];
          var planDate = dp.date || dp.PlanDate;
          if (!planDate) continue;

          var exJson = '';
          if (typeof dp.exercises === 'string') {
            exJson = dp.exercises;
          } else if (Array.isArray(dp.exercises) || typeof dp.exercises === 'object') {
            exJson = JSON.stringify(dp.exercises);
          } else if (dp.ExercisePlanJSON) {
            exJson = typeof dp.ExercisePlanJSON === 'string' ? dp.ExercisePlanJSON : JSON.stringify(dp.ExercisePlanJSON);
          }

          var existing = existingMap[planDate];
          if (existing) {
            // Không ghi đè nếu buổi tập đó đã hoàn thành
            if (existing.Status === 'completed') {
              savedPlans.push(existing);
              continue;
            }
            var updatedData = {
              WorkoutType: dp.workoutType || dp.WorkoutType || 'Tập luyện',
              Goal: dp.goal || dp.Goal || 'fat_loss',
              ExercisePlanJSON: exJson,
              CalorieTarget: dp.calorieTarget || dp.CalorieTarget || 1800,
              ProteinTargetG: dp.proteinTargetG || dp.ProteinTargetG || 130,
              RecoveryAdvice: dp.recoveryAdvice || dp.RecoveryAdvice || '',
              Source: 'AI_Weekly',
              Status: 'planned'
            };
            GymAI_Database.updateRow(GymAI_Config.SHEETS.DAILY_PLANS, 'PlanID', existing.PlanID, updatedData);
            savedPlans.push(updatedData);
          } else {
            var newPlanId = GymAI_Validation.generateId('PLAN');
            var newPlan = {
              PlanID: newPlanId,
              PlanDate: planDate,
              CreatedAt: now,
              Source: 'AI_Weekly',
              Goal: dp.goal || dp.Goal || 'fat_loss',
              WorkoutType: dp.workoutType || dp.WorkoutType || 'Tập luyện',
              ExercisePlanJSON: exJson,
              CalorieTarget: dp.calorieTarget || dp.CalorieTarget || 1800,
              ProteinTargetG: dp.proteinTargetG || dp.ProteinTargetG || 130,
              RecoveryAdvice: dp.recoveryAdvice || dp.RecoveryAdvice || '',
              Status: 'planned',
              AcceptedAt: '',
              CompletedAt: ''
            };
            GymAI_Database.appendRow(GymAI_Config.SHEETS.DAILY_PLANS, newPlan);
            savedPlans.push(newPlan);
          }
        }

        return GymAI_Validation.success({ count: savedPlans.length }, { message: 'Đã lưu lịch tập tuần thành công.' });
      } catch (err) {
        return GymAI_Validation.failure('Lỗi khi lưu lịch tập tuần: ' + err.message);
      }
    });
  }

  return {
    getDailyPlan: getDailyPlan,
    saveDailyPlan: saveDailyPlan,
    acceptPlan: acceptPlan,
    getWeeklyPlan: getWeeklyPlan,
    saveWeeklyPlanBatch: saveWeeklyPlanBatch
  };
})();

/**
 * Các API toàn cục xuất khẩu cho google.script.run
 */
function gymAIGetDailyPlan(date) {
  return GymAI_PlanService.getDailyPlan(date);
}

function gymAIAcceptPlan(planId) {
  return GymAI_PlanService.acceptPlan(planId);
}

