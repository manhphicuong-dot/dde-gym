/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_WeeklyPlanService.gs
 * Chức năng: Quản lý Thẻ Plan Tuần, Lịch PT nền, Điều chỉnh AI từng ngày và So sánh Kế hoạch vs Thực tế.
 */

var GymAI_WeeklyPlanService = (function() {

  /**
   * Chuẩn hóa giá trị ngày bất kỳ thành chuỗi YYYY-MM-DD an toàn
   */
  function toDateStr(val) {
    if (!val) return '';
    if (val instanceof Date) {
      return Utilities.formatDate(val, GymAI_Config.TIMEZONE, 'yyyy-MM-dd');
    }
    var str = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
      return str.substring(0, 10);
    }
    var d = new Date(str);
    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(d, GymAI_Config.TIMEZONE, 'yyyy-MM-dd');
    }
    return str;
  }

  /**
   * Tính ngày Thứ Hai đầu tuần của một ngày bất kỳ (chuẩn YYYY-MM-DD theo giờ VN)
   */
  function getMondayOfWeek(dateObj) {
    var dateStr = toDateStr(dateObj || new Date());
    var parts = dateStr.split('-');
    var d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
    var dayOfWeek = d.getDay(); // 0 = CN, 1 = T2
    var diff = (dayOfWeek === 0 ? -6 : 1) - dayOfWeek;
    d.setDate(d.getDate() + diff);
    return GymAI_Validation.formatLocalDate(d);
  }

  /**
   * Tạo ID tuần chuẩn theo ngày bắt đầu: WEEK_YYYYMMDD
   */
  function buildWeeklyPlanId(weekStartDateStr) {
    return 'WEEK_' + String(weekStartDateStr).replace(/-/g, '');
  }

  /**
   * Lấy danh sách các thẻ tuần (quá khứ, hiện tại, tương lai gần)
   * Tự động khởi tạo thẻ tuần hiện tại nếu chưa có trong DB
   */
  function getWeeklyPlans(filters) {
    try {
      var allWeeklyPlans = GymAI_Database.getRows(GymAI_Config.SHEETS.WEEKLY_PLANS);
      var currentMondayStr = getMondayOfWeek(new Date());
      var currentWeeklyPlanId = buildWeeklyPlanId(currentMondayStr);

      // Nếu chưa có tuần hiện tại, tự động tạo thẻ tuần hiện tại với Lịch PT nền
      var hasCurrentWeek = false;
      for (var i = 0; i < allWeeklyPlans.length; i++) {
        var pId = String(allWeeklyPlans[i].WeeklyPlanID || '').trim();
        var pStart = toDateStr(allWeeklyPlans[i].WeekStartDate);
        if (pId === currentWeeklyPlanId || pStart === currentMondayStr) {
          hasCurrentWeek = true;
          break;
        }
      }

      if (!hasCurrentWeek) {
        initWeekWithPTSchedule(currentMondayStr);
        allWeeklyPlans = GymAI_Database.getRows(GymAI_Config.SHEETS.WEEKLY_PLANS);
      }

      // Lọc trùng lặp tuần (giữ lại bản ghi có Version cao nhất nếu có nhiều dòng trùng)
      var uniqueWeeksMap = {};
      for (var u = 0; u < allWeeklyPlans.length; u++) {
        var itemW = allWeeklyPlans[u];
        var sDateKey = toDateStr(itemW.WeekStartDate);
        if (!sDateKey) continue;
        if (!uniqueWeeksMap[sDateKey] || (parseInt(itemW.Version, 10) || 1) >= (parseInt(uniqueWeeksMap[sDateKey].Version, 10) || 1)) {
          uniqueWeeksMap[sDateKey] = itemW;
        }
      }

      var dedupedWeeklyPlans = [];
      for (var k in uniqueWeeksMap) {
        if (uniqueWeeksMap.hasOwnProperty(k)) {
          dedupedWeeklyPlans.push(uniqueWeeksMap[k]);
        }
      }

      // Sắp xếp các tuần giảm dần (tuần mới nhất lên trước)
      dedupedWeeklyPlans.sort(function(a, b) {
        return new Date(toDateStr(b.WeekStartDate)).getTime() - new Date(toDateStr(a.WeekStartDate)).getTime();
      });

      // Đọc các buổi tập thực tế và chi tiết ngày để tính tiến độ
      var allDetails = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS);
      var allSessions = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_SESSIONS);

      var results = dedupedWeeklyPlans.map(function(wp) {
        var wStart = toDateStr(wp.WeekStartDate);
        var wEnd = toDateStr(wp.WeekEndDate);
        var isCurrent = (wStart === currentMondayStr);

        // Đếm số ngày tập và số buổi đã hoàn thành
        var weekDetails = allDetails.filter(function(d) {
          var dDate = toDateStr(d.Date);
          return String(d.WeeklyPlanID) === String(wp.WeeklyPlanID) || (dDate >= wStart && dDate <= wEnd);
        });

        var totalWorkoutDays = 0;
        var completedWorkoutDays = 0;
        var restDaysCount = 0;

        weekDetails.forEach(function(dt) {
          var isRest = dt.WorkoutType && dt.WorkoutType.toLowerCase().includes('nghỉ');
          if (isRest) {
            restDaysCount++;
          } else {
            totalWorkoutDays++;
            if (dt.Status === 'completed' || dt.Status === 'hoan_thanh') {
              completedWorkoutDays++;
            }
          }
        });

        // Nếu chưa có details, lấy theo mặc định của PT (5 buổi tập, 2 buổi nghỉ)
        if (totalWorkoutDays === 0 && restDaysCount === 0) {
          totalWorkoutDays = 5;
          restDaysCount = 2;
        }

        // Tính số buổi hoàn thành thực tế từ GYM_WORKOUT_SESSIONS
        var completedSessionsInWeek = allSessions.filter(function(s) {
          var sDate = toDateStr(s.Date);
          return sDate >= wStart && sDate <= wEnd && String(s.Status).toLowerCase() === 'completed';
        }).length;

        var progressPct = totalWorkoutDays > 0 ? 
          Math.min(100, Math.round((Math.max(completedWorkoutDays, completedSessionsInWeek) / totalWorkoutDays) * 100)) : 0;

        return {
          weeklyPlanId: wp.WeeklyPlanID,
          WeeklyPlanID: wp.WeeklyPlanID,
          weekStartDate: wStart,
          WeekStartDate: wStart,
          weekEndDate: wEnd,
          WeekEndDate: wEnd,
          version: wp.Version || 1,
          Version: wp.Version || 1,
          source: wp.Source || 'PT_Base',
          Source: wp.Source || 'PT_Base',
          status: wp.Status || 'da_xac_nhan',
          Status: wp.Status || 'da_xac_nhan',
          weeklySummary: wp.WeeklySummary || 'Lịch tập chuẩn theo giáo án PT (Upper - Legs - Cardio).',
          WeeklySummary: wp.WeeklySummary || 'Lịch tập chuẩn theo giáo án PT (Upper - Legs - Cardio).',
          createdAt: wp.CreatedAt,
          CreatedAt: wp.CreatedAt,
          confirmedAt: wp.ConfirmedAt,
          ConfirmedAt: wp.ConfirmedAt,
          isCurrentWeek: isCurrent,
          totalWorkoutDays: totalWorkoutDays,
          completedWorkoutDays: Math.max(completedWorkoutDays, completedSessionsInWeek),
          restDaysCount: restDaysCount,
          progressPct: progressPct
        };
      });

      return GymAI_Validation.success(results);
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi tải danh sách tuần: ' + e.message);
    }
  }

  /**
   * Khởi tạo tuần mới với Lịch PT nền tảng (sử dụng Batch Append)
   */
  function initWeekWithPTSchedule(mondayStr) {
    mondayStr = getMondayOfWeek(mondayStr || new Date());
    return GymAI_Validation.withLock(function() {
      var currentWId = buildWeeklyPlanId(mondayStr);

      // Kiểm tra an toàn: Nếu tuần đã được tạo trong lúc chờ lock, lập tức trả về
      var checkExisting = GymAI_Database.getRows(GymAI_Config.SHEETS.WEEKLY_PLANS);
      for (var c = 0; c < checkExisting.length; c++) {
        if (checkExisting[c].WeeklyPlanID === currentWId || toDateStr(checkExisting[c].WeekStartDate) === mondayStr) {
          return checkExisting[c];
        }
      }

      var parts = String(mondayStr).split('-');
      var monday = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
      var sunday = new Date(monday);
      sunday.setDate(monday.getDate() + 6);
      var sundayStr = GymAI_Validation.formatLocalDate(sunday);
      var weeklyPlanId = currentWId;
      var nowStr = GymAI_Validation.formatLocalDateTime(new Date());

      // 1. Tạo bản ghi GYM_WEEKLY_PLANS
      var weeklyRecord = {
        WeeklyPlanID: weeklyPlanId,
        WeekStartDate: mondayStr,
        WeekEndDate: sundayStr,
        Version: 1,
        Source: 'PT_Base',
        Status: 'da_xac_nhan',
        WeeklySummary: 'Thời khóa biểu PT nền tảng: Thứ 2 (Legs A), Thứ 3 (Upper A), Thứ 4 (Nghỉ), Thứ 5 (Legs B), Thứ 6 (Upper B), Thứ 7 (Cardio), CN (Nghỉ).',
        CreatedAt: nowStr,
        ConfirmedAt: nowStr,
        SupersedesPlanID: ''
      };
      GymAI_Database.appendRow(GymAI_Config.SHEETS.WEEKLY_PLANS, weeklyRecord);

      // 2. Tạo 7 ngày trong GYM_DAILY_PLAN_DETAILS & đồng bộ GYM_DAILY_PLANS (Batch Insert nhanh)
      var base7Days = GymAI_PTTemplate.generateBaseWeekSchedule(mondayStr);
      var detailRecords = [];
      var dailyPlanRows = [];

      for (var i = 0; i < base7Days.length; i++) {
        var day = base7Days[i];
        var dailyPlanId = 'DAY_' + day.date.replace(/-/g, '');
        var exJson = JSON.stringify(day.exercises || []);

        detailRecords.push({
          DailyPlanID: dailyPlanId,
          WeeklyPlanID: weeklyPlanId,
          Date: day.date,
          MuscleGroup: day.muscleGroup || 'FullBody',
          WorkoutType: day.workoutType || 'Tập luyện',
          ExercisePlanJSON: exJson,
          DurationMinutes: day.estimatedDurationMinutes || 60,
          Status: 'chua_tap',
          AdjustmentReason: 'Lịch PT nền tảng',
          CreatedAt: nowStr
        });

        dailyPlanRows.push({
          PlanID: dailyPlanId,
          PlanDate: day.date,
          CreatedAt: nowStr,
          Source: 'PT_Base',
          Goal: 'fat_loss',
          WorkoutType: day.workoutType || 'Tập luyện',
          ExercisePlanJSON: exJson,
          CalorieTarget: day.calorieTarget || 1800,
          ProteinTargetG: day.proteinTargetG || 130,
          RecoveryAdvice: day.recoveryAdvice || '',
          Status: 'planned',
          AcceptedAt: nowStr,
          CompletedAt: ''
        });
      }

      GymAI_Database.appendRows(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS, detailRecords);
      GymAI_Database.appendRows(GymAI_Config.SHEETS.DAILY_PLANS, dailyPlanRows);

      return weeklyRecord;
    });
  }

  /**
   * Lấy chi tiết một tuần (gồm 7 thẻ ngày) - Luôn đảm bảo trả về 7 ngày hoàn chỉnh
   */
  function getWeeklyPlan(weeklyPlanIdOrDate) {
    try {
      var mondayStr = '';
      if (!weeklyPlanIdOrDate) {
        mondayStr = getMondayOfWeek(new Date());
      } else if (String(weeklyPlanIdOrDate).indexOf('WEEK_') === 0) {
        var raw = String(weeklyPlanIdOrDate).replace('WEEK_', '');
        if (raw.length === 8) {
          mondayStr = raw.substring(0, 4) + '-' + raw.substring(4, 6) + '-' + raw.substring(6, 8);
        } else {
          mondayStr = getMondayOfWeek(new Date());
        }
      } else {
        mondayStr = getMondayOfWeek(weeklyPlanIdOrDate);
      }

      var targetWId = buildWeeklyPlanId(mondayStr);
      var allWeeks = GymAI_Database.getRows(GymAI_Config.SHEETS.WEEKLY_PLANS);
      var targetWeek = null;

      for (var w = 0; w < allWeeks.length; w++) {
        var wStartStr = toDateStr(allWeeks[w].WeekStartDate);
        if (allWeeks[w].WeeklyPlanID === targetWId || wStartStr === mondayStr) {
          targetWeek = allWeeks[w];
          break;
        }
      }

      // Nếu chưa có trong bảng, tự động khởi tạo tuần đó
      if (!targetWeek) {
        targetWeek = initWeekWithPTSchedule(mondayStr);
      }

      var targetStart = targetWeek ? toDateStr(targetWeek.WeekStartDate) : mondayStr;
      var targetEnd = targetWeek ? toDateStr(targetWeek.WeekEndDate) : '';
      if (!targetEnd) {
        var mDate = new Date(targetStart);
        mDate.setDate(mDate.getDate() + 6);
        targetEnd = GymAI_Validation.formatLocalDate(mDate);
      }

      // 1. Tạo danh sách chuẩn đúng 7 ngày từ Thứ Hai đến Chủ Nhật
      var parts = targetStart.split('-');
      var startM = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
      var dayNames = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      var standardDays = [];
      for (var d = 0; d < 7; d++) {
        var dayD = new Date(startM);
        dayD.setDate(startM.getDate() + d);
        var curDateStr = GymAI_Validation.formatLocalDate(dayD);
        standardDays.push({
          date: curDateStr,
          dayOfWeek: dayNames[dayD.getDay()]
        });
      }

      // 2. Thu thập bản ghi từ DAILY_PLAN_DETAILS, khử trùng lặp theo Date (lấy bản ghi mới nhất)
      var allDetails = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS);
      var detailsByDate = {};
      for (var i = 0; i < allDetails.length; i++) {
        var dDate = toDateStr(allDetails[i].Date);
        if (dDate) {
          detailsByDate[dDate] = allDetails[i];
        }
      }

      // 3. Chuẩn bị lịch PT nền tảng làm fallback nếu ngày nào chưa có dữ liệu
      var baseDays = GymAI_PTTemplate.generateBaseWeekSchedule(targetStart);
      var baseByDate = {};
      for (var b = 0; b < baseDays.length; b++) {
        baseByDate[baseDays[b].date] = baseDays[b];
      }

      // 4. Đọc buổi tập thực tế để cập nhật trạng thái hoàn thành
      var allSessions = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_SESSIONS);

      // 5. Lắp ráp đúng 7 ngày duy nhất (Thứ 2 đến Chủ Nhật), loại bỏ hoàn toàn trùng lặp
      var daysFormatted = standardDays.map(function(sDay) {
        var item = detailsByDate[sDay.date];
        var baseDay = baseByDate[sDay.date] || {};

        var exercises = [];
        var muscleGroup = 'FullBody';
        var workoutType = 'Tập luyện';
        var durationMinutes = 60;
        var status = 'chua_tap';
        var adjustmentReason = '';
        var dailyPlanId = 'DAY_' + sDay.date.replace(/-/g, '');

        if (item) {
          dailyPlanId = String(item.DailyPlanID || dailyPlanId);
          muscleGroup = String(item.MuscleGroup || 'FullBody');
          workoutType = String(item.WorkoutType || 'Tập luyện');
          durationMinutes = parseInt(item.DurationMinutes, 10) || 60;
          status = item.Status || 'chua_tap';
          adjustmentReason = String(item.AdjustmentReason || '');
          try {
            if (item.ExercisePlanJSON) {
              exercises = typeof item.ExercisePlanJSON === 'string' ? JSON.parse(item.ExercisePlanJSON) : item.ExercisePlanJSON;
            }
          } catch (e) {
            exercises = [];
          }
        } else if (baseDay && baseDay.exercises) {
          muscleGroup = baseDay.muscleGroup || 'FullBody';
          workoutType = baseDay.workoutType || 'Tập luyện';
          durationMinutes = baseDay.estimatedDurationMinutes || 60;
          exercises = baseDay.exercises || [];
          adjustmentReason = 'Khởi tạo theo Lịch PT';
        }

        // Kiểm tra xem ngày này đã hoàn thành buổi tập thực tế chưa
        for (var s = 0; s < allSessions.length; s++) {
          if (toDateStr(allSessions[s].Date) === sDay.date && String(allSessions[s].Status).toLowerCase() === 'completed') {
            status = 'hoan_thanh';
            break;
          }
        }

        var isRest = !!(workoutType && workoutType.toLowerCase().includes('nghỉ')) || (muscleGroup && muscleGroup.toLowerCase() === 'rest');

        return {
          dailyPlanId: dailyPlanId,
          date: sDay.date,
          dayOfWeek: sDay.dayOfWeek,
          muscleGroup: muscleGroup,
          workoutType: workoutType,
          isRestDay: isRest,
          durationMinutes: durationMinutes,
          status: status,
          adjustmentReason: adjustmentReason,
          exercises: exercises,
          isToday: (sDay.date === GymAI_Validation.formatLocalDate(new Date()))
        };
      });

      return GymAI_Validation.success({
        weeklyPlanId: targetWId,
        weekStartDate: targetStart,
        weekEndDate: targetEnd,
        startDate: targetStart,
        endDate: targetEnd,
        status: targetWeek ? String(targetWeek.Status || 'da_xac_nhan') : 'da_xac_nhan',
        weeklySummary: targetWeek ? String(targetWeek.WeeklySummary || 'Thời khóa biểu phân bổ cân bằng các nhóm cơ.') : 'Thời khóa biểu phân bổ cân bằng các nhóm cơ.',
        days: daysFormatted
      });
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi tải chi tiết tuần: ' + e.message);
    }
  }

  /**
   * Xác nhận áp dụng kế hoạch tuần
   */
  function confirmWeeklyPlan(weeklyPlanId) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!weeklyPlanId) throw new Error('Thiếu WeeklyPlanID.');
        var nowStr = GymAI_Validation.formatLocalDateTime(new Date());

        GymAI_Database.updateRow(GymAI_Config.SHEETS.WEEKLY_PLANS, 'WeeklyPlanID', weeklyPlanId, {
          Status: 'da_xac_nhan',
          ConfirmedAt: nowStr
        });

        return GymAI_Validation.success({ weeklyPlanId: weeklyPlanId, status: 'da_xac_nhan' }, { message: 'Đã xác nhận áp dụng kế hoạch tuần thành công!' });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi xác nhận kế hoạch tuần: ' + e.message);
      }
    });
  }

  /**
   * CHỨC NĂNG QUAN TRỌNG: AI ĐIỀU CHỈNH BUỔI TẬP CỦA 1 NGÀY DUY NHẤT
   * Giữ nguyên 100% các ngày còn lại trong tuần. Kế hoạch gốc PT luôn được bảo toàn.
   */
  function requestDailyAdjustment(payload) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!payload || !payload.date || !payload.userRequest) {
          throw new Error('Vui lòng cung cấp ngày cần điều chỉnh và yêu cầu của bạn.');
        }

        var targetDate = payload.date;
        var userRequest = payload.userRequest.trim();
        var weeklyPlanId = payload.weeklyPlanId || buildWeeklyPlanId(GymAI_Validation.formatLocalDate(getMondayOfWeek(new Date(targetDate))));

        // 1. Lấy kế hoạch ngày hiện tại (Original Plan)
        var allDetails = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS);
        var currentDetail = null;
        for (var i = 0; i < allDetails.length; i++) {
          if (allDetails[i].Date === targetDate) {
            currentDetail = allDetails[i];
            break;
          }
        }

        if (!currentDetail) {
          throw new Error('Không tìm thấy kế hoạch ngày ' + targetDate);
        }

        var originalExercises = [];
        try {
          originalExercises = typeof currentDetail.ExercisePlanJSON === 'string' ? 
            JSON.parse(currentDetail.ExercisePlanJSON) : currentDetail.ExercisePlanJSON;
        } catch (e) {}

        // 2. Thu thập ngữ cảnh phục hồi & thể trạng gần nhất
        var bodyLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.BODY_LOG);
        bodyLogs.sort(function(a, b) { return new Date(b.DateTime).getTime() - new Date(a.DateTime).getTime(); });
        var latestBody = bodyLogs.length > 0 ? bodyLogs[0] : null;

        var exercisesList = GymAI_Database.getRows(GymAI_Config.SHEETS.EXERCISES);
        var allowedExercises = exercisesList.filter(function(ex) {
          return ex.Active === true || ex.Active === 'TRUE' || ex.Active === 'true' || ex.Active === 1;
        });

        // 3. Gọi AI chuyên biệt điều chỉnh 1 ngày
        var proposedResult = callAIDailyAdjustment(targetDate, currentDetail, originalExercises, userRequest, latestBody, allowedExercises);

        // 4. Lưu bản đề xuất vào GYM_PLAN_CHANGE_LOG (ở trạng thái chờ duyệt 'pending')
        var changeId = GymAI_Validation.generateId('CHG');
        var nowStr = GymAI_Validation.formatLocalDateTime(new Date());

        var changeLogRecord = {
          ChangeID: changeId,
          WeeklyPlanID: weeklyPlanId,
          DailyPlanID: currentDetail.DailyPlanID,
          OriginalPlanJSON: JSON.stringify({
            workoutType: currentDetail.WorkoutType,
            muscleGroup: currentDetail.MuscleGroup,
            durationMinutes: currentDetail.DurationMinutes,
            exercises: originalExercises
          }),
          ProposedPlanJSON: JSON.stringify(proposedResult.proposedPlan),
          UserRequest: userRequest,
          AIReason: proposedResult.aiReason,
          Status: 'pending',
          CreatedAt: nowStr,
          ConfirmedAt: ''
        };

        GymAI_Database.appendRow(GymAI_Config.SHEETS.PLAN_CHANGE_LOG, changeLogRecord);

        return GymAI_Validation.success({
          changeId: changeId,
          date: targetDate,
          userRequest: userRequest,
          aiReason: proposedResult.aiReason,
          impactNotes: proposedResult.impactNotes,
          originalPlan: {
            workoutType: currentDetail.WorkoutType,
            durationMinutes: currentDetail.DurationMinutes,
            exercises: originalExercises
          },
          proposedPlan: proposedResult.proposedPlan
        }, { message: 'AI đã tạo phương án điều chỉnh. Hãy xem đối chiếu và xác nhận nếu đồng ý.' });

      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi yêu cầu điều chỉnh: ' + e.message);
      }
    });
  }

  /**
   * Gọi Gemini AI phân tích và đề xuất điều chỉnh cho đúng 1 ngày
   */
  function callAIDailyAdjustment(dateStr, detail, originalExercises, userRequest, latestBody, allowedExercises) {
    var systemInstruction = 
      "Bạn là AI Coach chuyên điều chỉnh buổi tập gym theo nguyên tắc an toàn và tôn trọng lịch PT gốc.\n" +
      "Nhiệm vụ: Phân tích yêu cầu của người dùng đối với DUY NHẤT ngày " + dateStr + ".\n" +
      "QUY TẮC BẮT BUỘC:\n" +
      "1. CHỈ điều chỉnh ngày được chọn, TUYỆT ĐỐI không thay đổi các ngày khác trong tuần.\n" +
      "2. Nếu yêu cầu mệt / đau mỏi / ít thời gian: giảm mức tạ, giảm số hiệp (sets), rút ngắn thời lượng hoặc chuyển sang bài tương đương nhẹ hơn / phục hồi.\n" +
      "3. Nếu phòng gym đông hoặc thiếu máy: thay bằng bài tập tương đương cùng nhóm cơ.\n" +
      "4. Chỉ chọn bài tập có ExerciseID tồn tại trong danh mục được cung cấp.\n" +
      "5. Nêu rõ lý do thay đổi và đánh giá tác động.\n" +
      "Trả về BẮT BUỘC định dạng JSON hợp lệ theo schema yêu cầu.";

    var promptText = "Kế hoạch hiện tại của ngày " + dateStr + ":\n" +
      "- Tên buổi: " + detail.WorkoutType + "\n" +
      "- Nhóm cơ: " + detail.MuscleGroup + "\n" +
      "- Bài tập gốc của PT:\n" + JSON.stringify(originalExercises, null, 2) + "\n\n" +
      "Thể trạng người dùng gần nhất: " + (latestBody ? "Ngủ " + latestBody.SleepHours + "h, Năng lượng " + latestBody.EnergyLevel + "/5, Mỏi cơ " + latestBody.MuscleSoreness + "/5" : "Bình thường") + "\n\n" +
      "YÊU CẦU CỦA NGƯỜI DÙNG: \"" + userRequest + "\"\n\n" +
      "Danh mục bài tập cho phép: " + JSON.stringify(allowedExercises.map(function(e) { return { id: e.ExerciseID, name: e.Name, muscle: e.MuscleGroup }; })) + "\n\n" +
      "Hãy đưa ra phương án điều chỉnh bằng JSON:\n" +
      "{\n" +
      "  \"aiReason\": \"Giải thích chi tiết tại sao thay đổi hoặc giữ nguyên...\",\n" +
      "  \"impactNotes\": \"Đánh giá tác động đến khối lượng tập và khả năng hồi phục...\",\n" +
      "  \"proposedPlan\": {\n" +
      "    \"workoutType\": \"Tên buổi sau điều chỉnh (ví dụ: Legs A - Nhẹ / 30 phút / Phục hồi)\",\n" +
      "    \"muscleGroup\": \"" + detail.MuscleGroup + "\",\n" +
      "    \"estimatedDurationMinutes\": 35,\n" +
      "    \"exercises\": [\n" +
      "      {\n" +
      "        \"exerciseId\": \"EX_LEGS_01\",\n" +
      "        \"exerciseName\": \"Squat\",\n" +
      "        \"sets\": 3,\n" +
      "        \"reps\": 8,\n" +
      "        \"weightKg\": \"Giảm tạ khởi động\",\n" +
      "        \"restSeconds\": 75,\n" +
      "        \"targetRpe\": 6,\n" +
      "        \"changeType\": \"modified (hoặc kept / replaced / removed)\",\n" +
      "        \"notes\": \"Lý do thay đổi bài này...\"\n" +
      "      }\n" +
      "    ]\n" +
      "  }\n" +
      "}";

    var promptPayload = {
      contents: [{ role: "user", parts: [{ text: promptText }] }],
      systemInstruction: { parts: [{ text: systemInstruction }] },
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" }
    };

    var aiRes = GeminiEngine.call(promptPayload, {
      action: 'ADJUST_DAILY_PLAN_AI',
      json: true,
      temperature: 0.2
    });

    if (!aiRes || !aiRes.success || !aiRes.data) {
      var errDetail = (aiRes && aiRes.error) ? aiRes.error.message : 'Lỗi kết nối';
      throw new Error('AI Coach tạm thời không phản hồi (' + errDetail + '). Vui lòng thử lại sau.');
    }

    var parsed = aiRes.data;

    // Validate ExerciseIDs trong đề xuất
    var allowedMap = {};
    for (var a = 0; a < allowedExercises.length; a++) {
      allowedMap[allowedExercises[a].ExerciseID] = true;
    }
    if (parsed.proposedPlan && Array.isArray(parsed.proposedPlan.exercises)) {
      for (var e = 0; e < parsed.proposedPlan.exercises.length; e++) {
        var exItem = parsed.proposedPlan.exercises[e];
        if (exItem.exerciseId && !allowedMap[exItem.exerciseId]) {
          throw new Error('Bài tập ' + exItem.exerciseId + ' không nằm trong danh mục hợp lệ.');
        }
      }
    }

    return parsed;
  }

  /**
   * Người dùng bấm "XÁC NHẬN" áp dụng đề xuất điều chỉnh của AI
   */
  function confirmDailyAdjustment(changeId) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!changeId) throw new Error('Thiếu ChangeID.');

        var allLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.PLAN_CHANGE_LOG);
        var targetLog = null;
        for (var i = 0; i < allLogs.length; i++) {
          if (String(allLogs[i].ChangeID) === String(changeId)) {
            targetLog = allLogs[i];
            break;
          }
        }

        if (!targetLog) throw new Error('Không tìm thấy bản ghi thay đổi: ' + changeId);

        var proposedPlan = JSON.parse(targetLog.ProposedPlanJSON);
        var nowStr = GymAI_Validation.formatLocalDateTime(new Date());

        // 1. Cập nhật vào GYM_DAILY_PLAN_DETAILS
        var allDetails = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS);
        var targetDetail = null;
        for (var d = 0; d < allDetails.length; d++) {
          if (String(allDetails[d].DailyPlanID) === String(targetLog.DailyPlanID)) {
            targetDetail = allDetails[d];
            break;
          }
        }

        if (targetDetail) {
          GymAI_Database.updateRow(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS, 'DailyPlanID', targetDetail.DailyPlanID, {
            WorkoutType: proposedPlan.workoutType || targetDetail.WorkoutType,
            ExercisePlanJSON: JSON.stringify(proposedPlan.exercises || []),
            DurationMinutes: proposedPlan.estimatedDurationMinutes || targetDetail.DurationMinutes,
            AdjustmentReason: targetLog.AIReason,
            Status: 'da_dieu_chinh'
          });

          // 2. Đồng bộ vào GYM_DAILY_PLANS
          var allDailyPlans = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLANS);
          var matchedPlan = null;
          for (var p = 0; p < allDailyPlans.length; p++) {
            if (String(allDailyPlans[p].PlanDate) === String(targetDetail.Date)) {
              matchedPlan = allDailyPlans[p];
              break;
            }
          }

          if (matchedPlan) {
            GymAI_Database.updateRow(GymAI_Config.SHEETS.DAILY_PLANS, 'PlanID', matchedPlan.PlanID, {
              WorkoutType: proposedPlan.workoutType || matchedPlan.WorkoutType,
              ExercisePlanJSON: JSON.stringify(proposedPlan.exercises || []),
              Status: 'accepted'
            });
          }
        }

        // 3. Đánh dấu log là đã xác nhận
        GymAI_Database.updateRow(GymAI_Config.SHEETS.PLAN_CHANGE_LOG, 'ChangeID', changeId, {
          Status: 'confirmed',
          ConfirmedAt: nowStr
        });

        return GymAI_Validation.success({ changeId: changeId, status: 'confirmed' }, { message: 'Đã xác nhận và áp dụng buổi tập điều chỉnh!' });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi xác nhận điều chỉnh: ' + e.message);
      }
    });
  }

  /**
   * Người dùng bấm "TỪ CHỐI" đề xuất điều chỉnh của AI -> Giữ nguyên lịch cũ 100%
   */
  function rejectPlanChange(changeId) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!changeId) throw new Error('Thiếu ChangeID.');
        GymAI_Database.updateRow(GymAI_Config.SHEETS.PLAN_CHANGE_LOG, 'ChangeID', changeId, {
          Status: 'rejected',
          ConfirmedAt: GymAI_Validation.formatLocalDateTime(new Date())
        });
        return GymAI_Validation.success({ changeId: changeId, status: 'rejected' }, { message: 'Đã từ chối điều chỉnh. Kế hoạch ban đầu được giữ nguyên.' });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi từ chối thay đổi: ' + e.message);
      }
    });
  }

  /**
   * Xem lịch sử điều chỉnh của một ngày
   */
  function getPlanChangeHistory(dailyPlanId) {
    try {
      var allLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.PLAN_CHANGE_LOG);
      var history = allLogs.filter(function(l) {
        return String(l.DailyPlanID) === String(dailyPlanId);
      });
      return GymAI_Validation.success(history);
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi tải lịch sử điều chỉnh: ' + e.message);
    }
  }

  /**
   * SO SÁNH KẾ HOẠCH VS KẾT QUẢ THỰC TẾ (Plan vs Actual)
   */
  function getPlanVsActual(weeklyPlanIdOrDate) {
    try {
      var weekRes = getWeeklyPlan(weeklyPlanIdOrDate);
      if (!weekRes.ok) return weekRes;

      var days = weekRes.data.days;
      var allSessions = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_SESSIONS);
      var allDetails = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_DETAILS);

      var comparisons = days.map(function(d) {
        var dateStr = d.date;
        var plannedExercises = d.exercises || [];

        // Tìm buổi tập thực tế của ngày đó
        var actualSession = null;
        for (var s = 0; s < allSessions.length; s++) {
          if (String(allSessions[s].Date) === dateStr && String(allSessions[s].Status).toLowerCase() === 'completed') {
            actualSession = allSessions[s];
            break;
          }
        }

        var actualSets = [];
        if (actualSession) {
          actualSets = allDetails.filter(function(dt) {
            return String(dt.SessionID) === String(actualSession.SessionID);
          });
        }

        return {
          date: dateStr,
          dayOfWeek: d.dayOfWeek,
          workoutType: d.workoutType,
          isRestDay: d.isRestDay,
          plannedDuration: d.durationMinutes,
          actualDuration: actualSession ? actualSession.DurationMinutes : 0,
          actualRpe: actualSession ? actualSession.RPE : null,
          hasTrained: !!actualSession,
          plannedExercisesCount: plannedExercises.length,
          actualSetsCount: actualSets.length,
          plannedExercises: plannedExercises,
          actualSets: actualSets
        };
      });

      return GymAI_Validation.success(comparisons);
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi so sánh kế hoạch vs thực tế: ' + e.message);
    }
  }

  /**
   * Cập nhật trực tiếp nhóm cơ và/hoặc danh sách bài tập cho 1 ngày
   */
  function saveDayPlan(payload) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!payload || !payload.date) throw new Error('Thiếu thông tin ngày cần lưu.');
        var date = payload.date;
        var muscleGroup = payload.muscleGroup || '';
        var exercises = payload.exercises || [];
        var workoutType = payload.workoutType || (muscleGroup ? ('Tập ' + muscleGroup) : 'Tập luyện');
        var durationMinutes = payload.durationMinutes || (exercises.length > 0 ? 50 : 0);
        var reason = payload.reason || 'Người dùng chỉnh sửa';

        if (typeof GymAI_AIService !== 'undefined' && GymAI_AIService.saveDayPlanToSheets) {
          GymAI_AIService.saveDayPlanToSheets(date, {
            muscleGroup: muscleGroup,
            workoutType: workoutType,
            exercises: exercises,
            estimatedDurationMinutes: durationMinutes,
            isRestDay: (muscleGroup.toLowerCase().indexOf('nghỉ') !== -1 || muscleGroup === 'Rest'),
            calorieTarget: payload.calorieTarget || 1850,
            proteinTargetG: payload.proteinTargetG || 135,
            recoveryAdvice: payload.recoveryAdvice || ''
          }, reason);
        }

        return GymAI_Validation.success({ date: date, muscleGroup: muscleGroup, exercises: exercises }, {
          message: 'Đã lưu kế hoạch cho ngày ' + date + ' thành công!'
        });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi lưu kế hoạch ngày: ' + e.message);
      }
    });
  }

  /**
   * Cập nhật nhanh nhóm cơ của ngày
   */
  function updateDayMuscleGroup(date, muscleGroup) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!date) throw new Error('Thiếu ngày cần cập nhật.');
        var details = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS);
        for (var i = 0; i < details.length; i++) {
          if (String(details[i].Date) === String(date)) {
            GymAI_Database.updateRow(GymAI_Config.SHEETS.DAILY_PLAN_DETAILS, 'Date', date, {
              MuscleGroup: muscleGroup
            });
            break;
          }
        }
        return GymAI_Validation.success({ date: date, muscleGroup: muscleGroup });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi cập nhật nhóm cơ: ' + e.message);
      }
    });
  }

  return {
    getWeeklyPlans: getWeeklyPlans,
    getWeeklyPlan: getWeeklyPlan,
    confirmWeeklyPlan: confirmWeeklyPlan,
    requestDailyAdjustment: requestDailyAdjustment,
    confirmDailyAdjustment: confirmDailyAdjustment,
    rejectPlanChange: rejectPlanChange,
    getPlanChangeHistory: getPlanChangeHistory,
    getPlanVsActual: getPlanVsActual,
    saveDayPlan: saveDayPlan,
    updateDayMuscleGroup: updateDayMuscleGroup
  };
})();

/**
 * Các API toàn cục xuất khẩu cho google.script.run
 */
function gymAIGetWeeklyPlans(filters) {
  return GymAI_WeeklyPlanService.getWeeklyPlans(filters);
}

function gymAIGetWeeklyPlan(weeklyPlanId) {
  return GymAI_WeeklyPlanService.getWeeklyPlan(weeklyPlanId);
}

function gymAIConfirmWeeklyPlan(weeklyPlanId) {
  return GymAI_WeeklyPlanService.confirmWeeklyPlan(weeklyPlanId);
}

function gymAIRequestDailyAdjustment(payload) {
  return GymAI_WeeklyPlanService.requestDailyAdjustment(payload);
}

function gymAIConfirmDailyAdjustment(changeId) {
  return GymAI_WeeklyPlanService.confirmDailyAdjustment(changeId);
}

function gymAIRejectPlanChange(changeId) {
  return GymAI_WeeklyPlanService.rejectPlanChange(changeId);
}

function gymAIGetPlanChangeHistory(dailyPlanId) {
  return GymAI_WeeklyPlanService.getPlanChangeHistory(dailyPlanId);
}

function gymAIGetPlanVsActual(weeklyPlanId) {
  return GymAI_WeeklyPlanService.getPlanVsActual(weeklyPlanId);
}

function gymAISaveDayPlan(payload) {
  return GymAI_WeeklyPlanService.saveDayPlan(payload);
}

function gymAIUpdateDayMuscleGroup(date, muscleGroup) {
  return GymAI_WeeklyPlanService.updateDayMuscleGroup(date, muscleGroup);
}
