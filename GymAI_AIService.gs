/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_AIService.gs
 * Chức năng: Tích hợp Google Gemini AI API backend, sinh nhận xét & kế hoạch tập luyện cá nhân hóa theo dữ liệu thực tế.
 */

var GymAI_AIService = (function() {


  /**
   * Thu thập dữ liệu bối cảnh 7-30 ngày
   */
  function gatherContextData(todayStr, userNote) {
    var profileRes = GymAI_ProfileService.getProfile();
    var profile = profileRes.ok ? profileRes.data : null;

    var bodyLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.BODY_LOG);
    bodyLogs.sort(function(a, b) { return new Date(b.DateTime).getTime() - new Date(a.DateTime).getTime(); });
    var recentBodyLogs = bodyLogs.slice(0, 30);

    var foodLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.FOOD_LOG);
    var yesterdayStr = getPreviousDateStr(todayStr);

    var yesterdayFood = foodLogs.filter(function(f) { return GymAI_Validation.normalizeDateStr(f.DateTime) === yesterdayStr; });
    var todayFood = foodLogs.filter(function(f) { return GymAI_Validation.normalizeDateStr(f.DateTime) === todayStr; });

    var workoutSessions = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_SESSIONS);
    workoutSessions.sort(function(a, b) { return new Date(b.StartAt).getTime() - new Date(a.StartAt).getTime(); });
    var recentSessions = workoutSessions.slice(0, 7);

    var workoutDetails = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_DETAILS);

    // Lấy danh mục bài tập active
    var exercises = GymAI_Database.getRows(GymAI_Config.SHEETS.EXERCISES);
    var allowedExercises = exercises.filter(function(e) {
      return e.Active === true || e.Active === 'TRUE' || e.Active === 'true' || e.Active === 1;
    });

    var todayBody = null;
    for (var b = 0; b < recentBodyLogs.length; b++) {
      if (GymAI_Validation.normalizeDateStr(recentBodyLogs[b].DateTime) === todayStr) {
        todayBody = recentBodyLogs[b];
        break;
      }
    }

    return {
      todayDate: todayStr,
      userNote: userNote || '',
      profile: profile,
      todayBody: todayBody,
      recentBodyLogs: recentBodyLogs.slice(0, 7),
      yesterdayFoodCount: yesterdayFood.length,
      todayFoodCount: todayFood.length,
      recentWorkouts: recentSessions,
      summary: {
        latestWeight: recentBodyLogs.length > 0 ? recentBodyLogs[0].WeightKg : null,
        weightTrend7D: GymAI_Analytics.calculate7DayWeightTrend ? GymAI_Analytics.calculate7DayWeightTrend(bodyLogs, todayStr) : null
      },
      allowedExercises: allowedExercises.map(function(ex) {
        return {
          id: ex.ExerciseID,
          name: ex.Name,
          muscleGroup: ex.MuscleGroup,
          type: ex.ExerciseType,
          equipment: ex.Equipment
        };
      })
    };
  }

  /**
   * Kiểm tra ExerciseID: chỉ chấp nhận bài tập có trong danh mục hoặc lịch PT nền
   */
  function validateExerciseIds(parsedAdvice, allowedExercises) {
    if (!parsedAdvice.workoutPlan || !Array.isArray(parsedAdvice.workoutPlan.exercises)) {
      return;
    }
    var allowedMap = {};
    for (var i = 0; i < (allowedExercises || []).length; i++) {
      if (allowedExercises[i] && allowedExercises[i].id) {
        allowedMap[allowedExercises[i].id] = true;
      }
    }

    // Luôn cho phép tất cả các bài tập trong Lịch PT nền tảng
    if (typeof GymAI_PTTemplate !== 'undefined' && GymAI_PTTemplate.BASE_SCHEDULE) {
      for (var b = 0; b < GymAI_PTTemplate.BASE_SCHEDULE.length; b++) {
        var ptExs = GymAI_PTTemplate.BASE_SCHEDULE[b].exercises || [];
        for (var px = 0; px < ptExs.length; px++) {
          if (ptExs[px].exerciseId) {
            allowedMap[ptExs[px].exerciseId] = true;
          }
        }
      }
    }

    var exercises = parsedAdvice.workoutPlan.exercises;
    for (var j = 0; j < exercises.length; j++) {
      var ex = exercises[j];
      var exId = ex.exerciseId || ex.ExerciseID;
      if (!exId) {
        ex.exerciseId = 'EX_LEGS_01';
        continue;
      }
      // Nếu là exerciseId hợp lệ trong danh mục hoặc có prefix EX_
      if (allowedMap[exId] || String(exId).indexOf('EX_') === 0) {
        continue;
      }
      // Tự động gán bài tập an toàn thay vì ném lỗi hủy cả tuần
      ex.exerciseId = 'EX_LEGS_01';
    }
  }


  /**
   * Lưu kế hoạch 1 ngày vào GYM_DAILY_PLAN_DETAILS và GYM_DAILY_PLANS
   */
  function saveDayPlanToSheets(date, dayData, reason) {
    try {
      var dailyPlanId = 'DAY_' + String(date).replace(/-/g, '');
      var exJson = JSON.stringify(dayData.exercises || []);
      var nowStr = GymAI_Validation.formatLocalDateTime(new Date());

      // 1. Cập nhật hoặc thêm vào GYM_DAILY_PLAN_DETAILS
      var details = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS);
      var existingDetail = null;
      for (var i = 0; i < details.length; i++) {
        if (String(details[i].Date) === String(date)) {
          existingDetail = details[i];
          break;
        }
      }

      var detailPayload = {
        DailyPlanID: dailyPlanId,
        Date: date,
        MuscleGroup: dayData.muscleGroup || '',
        WorkoutType: dayData.workoutType || '',
        ExercisePlanJSON: exJson,
        DurationMinutes: dayData.estimatedDurationMinutes || (dayData.isRestDay ? 0 : 50),
        Status: dayData.isRestDay ? 'nghi' : 'chua_tap',
        AdjustmentReason: reason || 'Kế hoạch theo nhóm cơ'
      };

      if (existingDetail) {
        GymAI_Database.updateRow(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS, 'Date', date, detailPayload);
      } else {
        detailPayload.CreatedAt = nowStr;
        GymAI_Database.appendRow(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS, detailPayload);
      }

      // 2. Cập nhật hoặc thêm vào GYM_DAILY_PLANS
      var plans = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLANS);
      var existingPlan = null;
      for (var p = 0; p < plans.length; p++) {
        if (String(plans[p].PlanDate) === String(date)) {
          existingPlan = plans[p];
          break;
        }
      }

      var planPayload = {
        PlanID: dailyPlanId,
        PlanDate: date,
        Source: 'AI_MusclePlan',
        Goal: 'fat_loss',
        WorkoutType: dayData.workoutType || '',
        ExercisePlanJSON: exJson,
        CalorieTarget: dayData.calorieTarget || 1850,
        ProteinTargetG: dayData.proteinTargetG || 135,
        RecoveryAdvice: dayData.recoveryAdvice || '',
        Status: dayData.isRestDay ? 'completed' : 'planned',
        AcceptedAt: nowStr
      };

      if (existingPlan) {
        GymAI_Database.updateRow(GymAI_Config.SHEETS.DAILY_PLANS, 'PlanDate', date, planPayload);
      } else {
        planPayload.CreatedAt = nowStr;
        GymAI_Database.appendRow(GymAI_Config.SHEETS.DAILY_PLANS, planPayload);
      }
    } catch (e) {
      Logger.log('Lỗi khi lưu ngày tập vào Sheets: ' + e.message);
    }
  }

  /**
   * AI tạo danh sách bài tập cho 1 ngày cụ thể theo nhóm cơ đã chọn
   * Lấy dữ liệu bài tập từ Sheet GYM_EXERCISES
   */
  function generateDayWorkoutByMuscle(payload) {
    if (!payload || !payload.date || !payload.muscleGroup) {
      return GymAI_Validation.failure('Vui lòng cung cấp ngày tập và nhóm cơ.');
    }

    var startTime = new Date().getTime();
    var date = payload.date;
    var muscleGroup = payload.muscleGroup;
    var userNotes = payload.userNotes || '';
    var preferredExerciseIds = payload.preferredExerciseIds || [];

    // Nếu là ngày nghỉ (Rest)
    var normMuscle = (typeof GymAI_WorkoutService !== 'undefined' && GymAI_WorkoutService.normalizeMuscle) ?
      GymAI_WorkoutService.normalizeMuscle(muscleGroup) : muscleGroup;

    if (normMuscle === 'Rest' || normMuscle.toLowerCase().indexOf('nghỉ') !== -1) {
      var restResult = {
        date: date,
        workoutType: 'Nghỉ ngơi & Phục hồi',
        muscleGroup: 'Rest',
        isRestDay: true,
        estimatedDurationMinutes: 0,
        calorieTarget: 1750,
        proteinTargetG: 125,
        exercises: [],
        recoveryAdvice: 'Hôm nay là ngày nghỉ phục hồi. Bạn hãy ngủ đủ 7-8 tiếng, uống đủ 2-2.5 lít nước, có thể đi bộ nhẹ nhàng hoặc lăn bọt giãn cơ để cơ bắp tái tạo tối đa.'
      };
      saveDayPlanToSheets(date, restResult, 'Ngày nghỉ phục hồi do người dùng chọn');
      return GymAI_Validation.success(restResult, { message: 'Đã thiết lập ngày nghỉ phục hồi cho ngày ' + date + '!' });
    }

    // Lấy bài tập từ Sheet GYM_EXERCISES lọc theo nhóm cơ
    var exRes = GymAI_WorkoutService.getExercisesByMuscleGroup(muscleGroup);
    var allowedExercises = (exRes && exRes.ok && exRes.data && exRes.data.length > 0) ? exRes.data : [];

    // Nếu không có bài tập nào của nhóm cơ này, lấy toàn bộ bài tập
    if (allowedExercises.length === 0) {
      var allExRes = GymAI_WorkoutService.getExercises();
      allowedExercises = (allExRes && allExRes.ok) ? allExRes.data : [];
    }

    var contextData = gatherContextData(date, userNotes);
    contextData.targetDate = date;
    contextData.selectedMuscleGroup = muscleGroup;
    contextData.preferredExerciseIds = preferredExerciseIds;
    contextData.allowedExercises = allowedExercises.map(function(e) {
      return {
        id: e.ExerciseID,
        name: e.Name,
        muscle: e.MuscleGroup,
        type: e.ExerciseType,
        equipment: e.Equipment,
        defaultSets: e.DefaultSets,
        defaultReps: e.DefaultReps,
        rest: e.RestSeconds,
        instructions: e.Instructions
      };
    });

    var systemInstruction =
      "Bạn là Huấn luyện viên thể hình & Dinh dưỡng cá nhân AI chuyên nghiệp.\n" +
      "Nhiệm vụ của bạn là thiết kế 1 buổi tập tối ưu cho ngày " + date + " theo đúng NHÓM CƠ NGƯỜI DÙNG ĐÃ CHỌN: \"" + muscleGroup + "\".\n" +
      "QUY TẮC CỐT LÕI:\n" +
      "1. CHỈ được chọn bài tập có id nằm trong danh mục bài tập cho phép (allowedExercises).\n" +
      "2. Chọn từ 3 đến 5 bài tập phù hợp nhất (nếu là Cardio chọn 1-2 bài), cân bằng giữa bài tập đa khớp (Compound) và cô lập (Isolation).\n" +
      "3. Nếu người dùng có chọn trước bài tập (preferredExerciseIds), hãy ưu tiên đưa các bài tập đó vào chương trình tập.\n" +
      "4. Thiết lập rõ: Sets (3-4 hiệp), Reps (6-15 lần), Mức tạ đề xuất (weightKg, ví dụ: 'Tạ đòn + 10kg/bên', 'Tạ đơn 8kg', 'Bodyweight'), Thời gian nghỉ (restSeconds: 60-90s), Target RPE (7-9), Ghi chú kỹ thuật (notes).\n" +
      "5. Trả kết quả BẮT BUỘC bằng JSON hợp lệ theo Schema.";

    var promptPayload = {
      contents: [
        {
          role: "user",
          parts: [
            {
              text: "Thông tin người dùng & Danh mục bài tập cho nhóm cơ " + muscleGroup + ":\n" +
                    JSON.stringify(contextData, null, 2) + "\n\n" +
                    "Hãy lập kế hoạch bài tập cho ngày " + date + " tập nhóm cơ: " + muscleGroup + ".\n" +
                    "Định dạng JSON yêu cầu:\n" +
                    "{\n" +
                    "  \"workoutType\": \"Tên buổi tập (ví dụ: Tập Ngực Chuyên Sâu / Chân & Mông / Thân Trên)\",\n" +
                    "  \"muscleGroup\": \"" + muscleGroup + "\",\n" +
                    "  \"isRestDay\": false,\n" +
                    "  \"estimatedDurationMinutes\": 50,\n" +
                    "  \"calorieTarget\": 1850,\n" +
                    "  \"proteinTargetG\": 135,\n" +
                    "  \"exercises\": [\n" +
                    "    {\n" +
                    "      \"exerciseId\": \"EX_CHEST_01\",\n" +
                    "      \"exerciseName\": \"Barbell Bench Press\",\n" +
                    "      \"muscleGroup\": \"Chest\",\n" +
                    "      \"sets\": 4,\n" +
                    "      \"reps\": 8,\n" +
                    "      \"weightKg\": \"Mức tạ đề xuất\",\n" +
                    "      \"restSeconds\": 90,\n" +
                    "      \"targetRpe\": 8,\n" +
                    "      \"notes\": \"Khóa chặt cơ core, giữ vai ổn định\"\n" +
                    "    }\n" +
                    "  ],\n" +
                    "  \"recoveryAdvice\": \"Lời khuyên bù nước, dinh dưỡng và giãn cơ sau buổi...\"\n" +
                    "}"
            }
          ]
        }
      ],
      systemInstruction: { parts: [{ text: systemInstruction }] },
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" }
    };

    var aiRes = GeminiEngine.call(promptPayload, {
      action: 'GENERATE_DAY_WORKOUT_AI',
      json: true,
      temperature: 0.2
    });

    var callSuccess = !!(aiRes && aiRes.success && aiRes.data);
    var parsed = callSuccess ? aiRes.data : null;
    var lastError = (!callSuccess && aiRes && aiRes.error) ? aiRes.error.message : null;

    if (!callSuccess || !parsed) {
      // Tự động Fallback: Lấy các bài tập từ Sheet BAITAP cho nhóm cơ này
      var fallbackExercises = allowedExercises.slice(0, 5).map(function(ex, idx) {
        return {
          exerciseId: ex.ExerciseID || ex.id || ('EX_' + idx),
          exerciseName: ex.Name || ex.ExerciseName || ex.name || 'Bài tập',
          muscleGroup: ex.MuscleGroup || muscleGroup,
          sets: parseInt(ex.DefaultSets, 10) || 3,
          reps: parseInt(ex.DefaultReps, 10) || 10,
          weightKg: 'Theo thực tế',
          restSeconds: parseInt(ex.RestSeconds, 10) || 60,
          targetRpe: 8,
          notes: ex.Instructions || 'Thực hiện chuẩn form'
        };
      });

      if (fallbackExercises.length > 0) {
        var fallbackDay = {
          date: date,
          workoutType: 'Tập ' + muscleGroup,
          muscleGroup: muscleGroup,
          isRestDay: false,
          estimatedDurationMinutes: fallbackExercises.length * 10,
          calorieTarget: 1850,
          proteinTargetG: 135,
          exercises: fallbackExercises,
          recoveryAdvice: 'Uống đủ nước và giãn cơ sau buổi tập.'
        };
        saveDayPlanToSheets(date, fallbackDay, 'Lên bài từ Sheet BAITAP');
        return GymAI_Validation.success(fallbackDay, {
          message: 'Đã lên ' + fallbackExercises.length + ' bài tập nhóm ' + muscleGroup + ' từ Sheet BAITAP!'
        });
      }

      return GymAI_Validation.failure(lastError || 'Không thể tạo bài tập từ AI.');
    }

    try {
      validateExerciseIds({ workoutPlan: parsed }, allowedExercises);

      var workoutDay = {
        date: date,
        workoutType: parsed.workoutType || ('Buổi tập ' + muscleGroup),
        muscleGroup: parsed.muscleGroup || muscleGroup,
        isRestDay: !!parsed.isRestDay,
        estimatedDurationMinutes: parsed.estimatedDurationMinutes || 50,
        calorieTarget: parsed.calorieTarget || 1850,
        proteinTargetG: parsed.proteinTargetG || 135,
        exercises: parsed.exercises || [],
        recoveryAdvice: parsed.recoveryAdvice || 'Uống đủ nước và giãn cơ sau buổi tập.'
      };

      saveDayPlanToSheets(date, workoutDay, 'AI thiết kế theo nhóm cơ ' + muscleGroup);

      return GymAI_Validation.success(workoutDay, {
        message: 'AI đã lên danh sách ' + workoutDay.exercises.length + ' bài tập cho ngày ' + date + ' (' + muscleGroup + ')!'
      });
    } catch (parseErr) {
      return GymAI_Validation.failure('Lỗi xử lý phản hồi từ AI: ' + parseErr.message);
    }
  }

  /**
   * AI tạo kế hoạch cho cả tuần dựa trên phân bổ nhóm cơ của từng thứ (Thứ 2 đến Chủ nhật)
   */
  function generateFullWeekByMuscles(payload) {
    if (!payload || !payload.weekStartDate || !payload.muscleSchedule) {
      return GymAI_Validation.failure('Vui lòng cung cấp ngày bắt đầu tuần và danh sách nhóm cơ các ngày.');
    }

    var weekStartDate = payload.weekStartDate;
    var muscleSchedule = payload.muscleSchedule; // Array 7 phần tử: [{ date: '...', muscleGroup: '...' }, ...]
    var userNotes = payload.userNotes || '';

    var results = [];
    for (var i = 0; i < muscleSchedule.length; i++) {
      var dayItem = muscleSchedule[i];
      var dayRes = generateDayWorkoutByMuscle({
        date: dayItem.date,
        muscleGroup: dayItem.muscleGroup,
        userNotes: userNotes,
        preferredExerciseIds: dayItem.preferredExerciseIds || []
      });
      if (dayRes.ok) {
        results.push(dayRes.data);
      } else {
        // Fallback ngày nghỉ hoặc mặc định nếu lỗi 1 ngày
        results.push({
          date: dayItem.date,
          workoutType: 'Buổi tập ' + dayItem.muscleGroup,
          muscleGroup: dayItem.muscleGroup,
          isRestDay: false,
          exercises: [],
          recoveryAdvice: 'Duy trì thể trạng tốt.'
        });
      }
    }

    var weeklyPlanId = 'WEEK_' + String(weekStartDate).replace(/-/g, '');
    var weekSummary = 'Kế hoạch tuần phân bổ theo nhóm cơ do AI thiết lập: ' + 
      muscleSchedule.map(function(m) { return m.muscleGroup; }).join(' → ') + '.';

    // Cập nhật thẻ tuần trong GYM_WEEKLY_PLANS
    var allWeeks = GymAI_Database.getRows(GymAI_Config.SHEETS.WEEKLY_PLANS);
    var existingWeek = null;
    for (var w = 0; w < allWeeks.length; w++) {
      if (allWeeks[w].WeeklyPlanID === weeklyPlanId || allWeeks[w].WeekStartDate === weekStartDate) {
        existingWeek = allWeeks[w];
        break;
      }
    }

    var nowStr = GymAI_Validation.formatLocalDateTime(new Date());
    if (existingWeek) {
      GymAI_Database.updateRow(GymAI_Config.SHEETS.WEEKLY_PLANS, 'WeeklyPlanID', existingWeek.WeeklyPlanID, {
        Status: 'da_xac_nhan',
        WeeklySummary: weekSummary,
        ConfirmedAt: nowStr
      });
    } else {
      var parts = String(weekStartDate).split('-');
      var mDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
      var sDate = new Date(mDate);
      sDate.setDate(mDate.getDate() + 6);
      var sundayStr = GymAI_Validation.formatLocalDate(sDate);

      GymAI_Database.appendRow(GymAI_Config.SHEETS.WEEKLY_PLANS, {
        WeeklyPlanID: weeklyPlanId,
        WeekStartDate: weekStartDate,
        WeekEndDate: sundayStr,
        Version: 1,
        Source: 'AI_MuscleWeekly',
        Status: 'da_xac_nhan',
        WeeklySummary: weekSummary,
        CreatedAt: nowStr,
        ConfirmedAt: nowStr,
        SupersedesPlanID: ''
      });
    }

    return GymAI_Validation.success({
      weeklyPlanId: weeklyPlanId,
      weekSummary: weekSummary,
      days: results
    }, { message: 'AI đã lên lịch tập hoàn tất cho cả 7 ngày trong tuần!' });
  }

  /**
   * AI tạo thêm các bài tập mới theo nhóm cơ và ghi thẳng vào Sheet GYM_EXERCISES
   */
  function generateExercisesForSheet(muscleGroup, count) {
    count = count || 5;

    var promptText = "Hãy tạo " + count + " bài tập Gym tiêu chuẩn và hiệu quả cao cho nhóm cơ: \"" + muscleGroup + "\".\n" +
      "Mỗi bài tập gồm:\n" +
      "- Name: Tên bài tập (kèm tên tiếng Anh chuẩn)\n" +
      "- MuscleGroup: " + muscleGroup + "\n" +
      "- ExerciseType: 'compound' hoặc 'isolation'\n" +
      "- Difficulty: 'beginner', 'intermediate' hoặc 'advanced'\n" +
      "- Equipment: Thiết bị sử dụng (Barbell, Dumbbells, Cable, Machine, Bodyweight...)\n" +
      "- Instructions: Hướng dẫn kỹ thuật thực hiện chuẩn xác (1-2 câu)\n" +
      "- DefaultSets: Số hiệp khuyến nghị (3-4)\n" +
      "- DefaultReps: Số lần lặp khuyến nghị (8-15)\n" +
      "- RestSeconds: Thời gian nghỉ (60-90)\n" +
      "- SafetyNotes: Lưu ý an toàn quan trọng\n\n" +
      "Trả về mảng JSON:\n" +
      "[\n" +
      "  {\n" +
      "    \"name\": \"Tên bài tập\",\n" +
      "    \"muscleGroup\": \"" + muscleGroup + "\",\n" +
      "    \"exerciseType\": \"compound\",\n" +
      "    \"difficulty\": \"intermediate\",\n" +
      "    \"equipment\": \"Dumbbells\",\n" +
      "    \"instructions\": \"Mô tả kỹ thuật...\",\n" +
      "    \"defaultSets\": 3,\n" +
      "    \"defaultReps\": 10,\n" +
      "    \"restSeconds\": 60,\n" +
      "    \"safetyNotes\": \"Lưu ý an toàn...\"\n" +
      "  }\n" +
      "]";

    try {
      var aiRes = GeminiEngine.call(promptText, {
        action: 'GENERATE_EXERCISES_SHEET',
        json: true,
        expectArray: true,
        temperature: 0.3
      });

      if (!aiRes || !aiRes.success || !aiRes.data) {
        throw new Error((aiRes && aiRes.error) ? aiRes.error.message : 'Không thể kết nối Gemini AI');
      }

      var newExList = Array.isArray(aiRes.data) ? aiRes.data : [];

      var sheet = GymAI_Config.getSpreadsheet().getSheetByName(GymAI_Config.SHEETS.EXERCISES);
      var added = [];

      var prefixMap = {
        'Chest': 'EX_CHEST_',
        'Back': 'EX_BACK_',
        'Legs': 'EX_LEGS_',
        'Glutes': 'EX_GLUTE_',
        'Shoulders': 'EX_SHOULDER_',
        'Arms': 'EX_ARMS_',
        'Core': 'EX_CORE_',
        'Cardio': 'EX_CARDIO_'
      };
      var norm = (typeof GymAI_WorkoutService !== 'undefined' && GymAI_WorkoutService.normalizeMuscle) ?
        GymAI_WorkoutService.normalizeMuscle(muscleGroup) : 'EX_';
      var pfx = prefixMap[norm] || ('EX_' + String(norm).toUpperCase().substring(0, 4) + '_');

      var timeTag = String(new Date().getTime()).substring(7);

      for (var i = 0; i < newExList.length; i++) {
        var ex = newExList[i];
        var exId = pfx + timeTag + '_' + (i + 1);
        var row = [
          exId,
          ex.name,
          ex.muscleGroup || muscleGroup,
          ex.exerciseType || 'compound',
          ex.difficulty || 'intermediate',
          ex.equipment || 'Gym Equipment',
          ex.instructions || '',
          parseInt(ex.defaultSets, 10) || 3,
          parseInt(ex.defaultReps, 10) || 10,
          parseInt(ex.restSeconds, 10) || 60,
          ex.safetyNotes || '',
          true
        ];
        sheet.appendRow(row);
        added.push({
          ExerciseID: exId,
          Name: ex.name,
          MuscleGroup: ex.muscleGroup || muscleGroup,
          Equipment: ex.equipment
        });
      }

      return GymAI_Validation.success(added, {
        message: 'AI đã tạo thành công ' + added.length + ' bài tập mới cho nhóm cơ ' + muscleGroup + ' và lưu vào Sheet!'
      });
    } catch (err) {
      return GymAI_Validation.failure('Lỗi khi AI tạo bài tập mới: ' + err.message);
    }
  }

  /**
   * Tạo Sheet BAITAP và dùng AI sinh toàn bộ bài tập đính kèm nhóm cơ lưu về Sheet
   */
  function generateAndSaveBaiTapWithAI(payload) {
    payload = payload || {};
    var clearExisting = !!payload.clearExisting;
    var targetGroups = payload.muscleGroups || [
      'Ngực',
      'Lưng - Xô',
      'Chân - Đùi',
      'Mông',
      'Vai',
      'Tay (Biceps & Triceps)',
      'Bụng & Core',
      'Cardio (Tim mạch)',
      'Giãn cơ & Phục hồi'
    ];
    var exercisesPerGroup = parseInt(payload.exercisesPerGroup, 10) || 4;

    // 1. Đảm bảo Sheet BAITAP đã được khởi tạo
    GymAI_Database.initBaiTapSheet(clearExisting);

    // 2. Chuẩn bị prompt gọi Gemini
    var promptText = 
      "Bạn là Huấn Luyện Viên Gym & Chuyên Gia Thể Hình quốc tế.\n" +
      "Hãy tạo danh sách bài tập gym CHUẨN XÁC, PHỔ BIẾN VÀ HIỆU QUẢ NHẤT cho từng nhóm cơ sau:\n" +
      targetGroups.map(function(g, i) { return (i + 1) + ". " + g; }).join("\n") + "\n\n" +
      "Yêu cầu cho mỗi nhóm cơ: Tạo từ " + exercisesPerGroup + " đến " + (exercisesPerGroup + 2) + " bài tập.\n" +
      "Phản hồi BẮT BUỘC là một JSON Array hợp lệ (không kèm bất kỳ markdown hay text nào bên ngoài JSON).\n" +
      "Mỗi phần tử trong array có cấu trúc chính xác:\n" +
      "[\n" +
      "  {\n" +
      "    \"exerciseId\": \"BT_CHEST_01\",\n" +
      "    \"exerciseName\": \"Barbell Bench Press (Đẩy ngực ngang đòn tạ)\",\n" +
      "    \"muscleGroup\": \"Ngực\",\n" +
      "    \"equipment\": \"Tạ đòn + Ghế phẳng\",\n" +
      "    \"defaultSets\": 4,\n" +
      "    \"defaultReps\": 8,\n" +
      "    \"restSeconds\": 90,\n" +
      "    \"difficulty\": \"Trung cấp\",\n" +
      "    \"instructions\": \"Hạ thanh đòn có kiểm soát chạm ngực giữa, hít sâu; đẩy dứt khoát lên và thở ra.\"\n" +
      "  }\n" +
      "]";

    var aiGeneratedExercises = [];
    try {
      var aiRes = GeminiEngine.call(promptText, {
        action: 'GENERATE_BAITAP_AI',
        json: true,
        expectArray: true,
        temperature: 0.3
      });
      if (aiRes && aiRes.success && Array.isArray(aiRes.data) && aiRes.data.length > 0) {
        aiGeneratedExercises = aiRes.data;
      }
    } catch (eAi) {
      Logger.log('AI Generation error, falling back to backup catalog: ' + eAi.message);
    }

    // Nếu AI không trả về (hoặc chưa có API key), sử dụng kho bài tập chuẩn hóa sẵn để người dùng luôn có dữ liệu phong phú
    if (aiGeneratedExercises.length === 0) {
      var catalog = GymAI_Database.FULL_EXERCISE_CATALOG || [];
      catalog.forEach(function(item) {
        aiGeneratedExercises.push({
          exerciseId: item[0],
          exerciseName: item[1],
          muscleGroup: item[2],
          equipment: item[5],
          defaultSets: item[7],
          defaultReps: item[8],
          restSeconds: item[9],
          instructions: item[6],
          difficulty: item[4]
        });
      });
    }

    // 3. Lưu vào Sheet BAITAP
    var saveResult = GymAI_Database.saveBaiTapBatch(aiGeneratedExercises, aiGeneratedExercises.length > 0 ? 'AI_Gemini' : 'Standard_Catalog');

    return GymAI_Validation.success({
      sheetName: 'BAITAP',
      addedCount: saveResult.addedCount,
      totalInSheet: saveResult.totalInSheet,
      exercises: aiGeneratedExercises.slice(0, 10)
    }, {
      message: '✓ Đã tạo thành công Sheet BAITAP và nạp ' + saveResult.addedCount + ' bài tập (Tổng ' + saveResult.totalInSheet + ' bài) đính kèm nhóm cơ do AI khởi tạo!'
    });
  }

  function cleanJsonString(str) {
    var cleaned = str.trim();
    if (cleaned.indexOf("```json") === 0) {
      cleaned = cleaned.substring(7);
    } else if (cleaned.indexOf("```") === 0) {
      cleaned = cleaned.substring(3);
    }
    if (cleaned.lastIndexOf("```") === cleaned.length - 3) {
      cleaned = cleaned.substring(0, cleaned.length - 3);
    }
    return cleaned.trim();
  }

  function getPreviousDateStr(dateStr) {
    var d = new Date(dateStr);
    d.setDate(d.getDate() - 1);
    return GymAI_Validation.formatLocalDate(d);
  }

  /**
   * Sinh hướng dẫn kỹ thuật chi tiết cho 1 bài tập cụ thể
   */
  function getExerciseInstructionAI(exerciseName, muscleGroup) {
    try {
      var prompt = 
        "Bạn là Huấn luyện viên thể hình (PT Gym) chuyên nghiệp.\n" +
        "Hãy viết hướng dẫn kỹ thuật thực hiện chuẩn xác và ngắn gọn, dễ hiểu cho bài tập: \"" + exerciseName + "\" (Nhóm cơ: " + (muscleGroup || 'Gym') + ").\n" +
        "Nội dung cần có 3 phần rõ ràng:\n" +
        "1. Tư thế chuẩn bị (Setup)\n" +
        "2. Kỹ thuật chuyển động & Hít thở (Execution & Breathing)\n" +
        "3. Lỗi sai phổ biến cần tránh & Cảm nhận cơ (Common mistakes & Mind-Muscle connection)\n" +
        "Trình bày dạng gạch đầu dòng rõ ràng, súc tích bằng tiếng Việt, dưới 200 từ.";

      var aiRes = GeminiEngine.call(prompt, {
        action: 'EXERCISE_INSTRUCTION_AI',
        json: false,
        temperature: 0.3
      });

      if (aiRes && aiRes.success && aiRes.text) {
        return { ok: true, data: aiRes.text.trim() };
      }
      var errDetail = (aiRes && aiRes.error) ? aiRes.error.message : 'Lỗi kết nối';
      return { ok: false, error: 'Không lấy được hướng dẫn từ AI: ' + errDetail };
    } catch (e) {
      return { ok: false, error: e.message };
    }
  }

  return {
    generateDayWorkoutByMuscle: generateDayWorkoutByMuscle,
    generateFullWeekByMuscles: generateFullWeekByMuscles,
    generateExercisesForSheet: generateExercisesForSheet,
    generateAndSaveBaiTapWithAI: generateAndSaveBaiTapWithAI,
    saveDayPlanToSheets: saveDayPlanToSheets,
    getExerciseInstructionAI: getExerciseInstructionAI
  };
})();

/**
 * Các API toàn cục xuất khẩu cho google.script.run
 */

function gymAIGenerateDayWorkoutByMuscle(payload) {
  return GymAI_AIService.generateDayWorkoutByMuscle(payload);
}

function gymAIGenerateFullWeekByMuscles(payload) {
  return GymAI_AIService.generateFullWeekByMuscles(payload);
}

function gymAIGenerateExercisesForSheet(muscleGroup, count) {
  return GymAI_AIService.generateExercisesForSheet(muscleGroup, count);
}

function gymAICreateBaiTapWithAI(payload) {
  return GymAI_AIService.generateAndSaveBaiTapWithAI(payload);
}

function gymAIGetExerciseInstructionAI(exerciseName, muscleGroup) {
  return GymAI_AIService.getExerciseInstructionAI(exerciseName, muscleGroup);
}
