/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_WorkoutService.gs
 * Chức năng: Quản lý buổi tập (Timer, Sets, Reps, Khôi phục phiên tập) và danh mục bài tập.
 */

var GymAI_WorkoutService = (function() {

  /**
   * Lấy danh mục bài tập đang hoạt động (Ưu tiên đọc từ Sheet BAITAP)
   */
  function getExercises() {
    try {
      var list = [];
      var seenNames = {};

      // 1. Đọc từ Sheet BAITAP (Ưu tiên cao nhất)
      try {
        var baitapRows = GymAI_Database.getRows(GymAI_Config.SHEETS.BAITAP || 'BAITAP');
        if (baitapRows && baitapRows.length > 0) {
          baitapRows.forEach(function(r, idx) {
            var id = r.ExerciseID || r['Mã bài tập'] || ('BT_' + (idx + 1));
            var name = (r.ExerciseName || r.Name || r['Tên bài tập'] || '').trim();
            if (!name) return;

            var nameLower = name.toLowerCase();
            if (seenNames[nameLower]) return;

            var item = {
              ExerciseID: id,
              exerciseId: id,
              Name: name,
              exerciseName: name,
              MuscleGroup: r.MuscleGroup || r['Nhóm cơ'] || 'Toàn thân',
              Equipment: r.Equipment || r['Thiết bị'] || 'Gym',
              DefaultSets: parseInt(r.DefaultSets || r['Số hiệp'] || 3, 10),
              DefaultReps: parseInt(r.DefaultReps || r['Số reps'] || r['Số lần (Reps)'] || 10, 10),
              RestSeconds: parseInt(r.RestSeconds || r['Nghỉ (giây)'] || r['Thời gian nghỉ (s)'] || 60, 10),
              Instructions: r.Instructions || r['Hướng dẫn kỹ thuật'] || r['Hướng dẫn thực hiện'] || '',
              Difficulty: r.Difficulty || r['Độ khó'] || 'intermediate',
              Source: r.Source || 'BAITAP',
              Active: true
            };
            list.push(item);
            seenNames[nameLower] = true;
          });
        }
      } catch (eBt) {}

      // 2. Nếu Sheet BAITAP chưa có hoặc muốn gộp bổ sung từ GYM_EXERCISES
      try {
        var gymExRows = GymAI_Database.getRows(GymAI_Config.SHEETS.EXERCISES);
        gymExRows.forEach(function(ex) {
          var name = (ex.Name || ex.exerciseName || '').trim();
          var nameLower = name.toLowerCase();
          var isActive = (ex.Active === true || ex.Active === 'TRUE' || ex.Active === 'true' || ex.Active === 1);
          if (name && isActive && !seenNames[nameLower]) {
            list.push(ex);
            seenNames[nameLower] = true;
          }
        });
      } catch (eEx) {}

      return GymAI_Validation.success(list);
    } catch (e) {
      return GymAI_Validation.failure('Không thể tải danh mục bài tập: ' + e.message);
    }
  }

  /**
   * Chuẩn hóa tên nhóm cơ hỗ trợ cả tiếng Việt và tiếng Anh
   */
  function normalizeMuscle(mg) {
    if (!mg) return '';
    var s = String(mg).toLowerCase().trim();
    if (s.indexOf('ngực') !== -1 || s.indexOf('chest') !== -1) return 'Chest';
    if (s.indexOf('lưng') !== -1 || s.indexOf('xô') !== -1 || s.indexOf('back') !== -1 || s.indexOf('lat') !== -1) return 'Back';
    if (s.indexOf('mông') !== -1 || s.indexOf('glute') !== -1 || s.indexOf('hip') !== -1) return 'Glutes';
    if (s.indexOf('chân') !== -1 || s.indexOf('đùi') !== -1 || s.indexOf('leg') !== -1 || s.indexOf('quad') !== -1 || s.indexOf('hamstring') !== -1) return 'Legs';
    if (s.indexOf('vai') !== -1 || s.indexOf('shoulder') !== -1 || s.indexOf('cầu vai') !== -1) return 'Shoulders';
    if (s.indexOf('tay') !== -1 || s.indexOf('arm') !== -1 || s.indexOf('bicep') !== -1 || s.indexOf('tricep') !== -1) return 'Arms';
    if (s.indexOf('bụng') !== -1 || s.indexOf('core') !== -1 || s.indexOf('abs') !== -1) return 'Core';
    if (s.indexOf('cardio') !== -1 || s.indexOf('tim mạch') !== -1 || s.indexOf('chạy') !== -1 || s.indexOf('đạp xe') !== -1) return 'Cardio';
    if (s.indexOf('nghỉ') !== -1 || s.indexOf('rest') !== -1 || s.indexOf('phục hồi') !== -1) return 'Rest';
    if (s.indexOf('thân trên') !== -1 || s.indexOf('upper') !== -1) return 'Upper';
    if (s.indexOf('thân dưới') !== -1 || s.indexOf('lower') !== -1) return 'Lower';
    if (s.indexOf('toàn thân') !== -1 || s.indexOf('full') !== -1) return 'FullBody';
    return s;
  }

  /**
   * Kiểm tra xem bài tập có thuộc nhóm cơ yêu cầu hay không
   */
  function isMuscleMatch(exMuscle, targetMuscle) {
    if (!targetMuscle || targetMuscle === 'all' || targetMuscle === 'all_muscles') return true;
    var normTarget = normalizeMuscle(targetMuscle);
    var normEx = normalizeMuscle(exMuscle);

    if (normTarget === 'Upper') {
      return normEx === 'Chest' || normEx === 'Back' || normEx === 'Shoulders' || normEx === 'Arms';
    }
    if (normTarget === 'Lower') {
      return normEx === 'Legs' || normEx === 'Glutes';
    }
    if (normTarget === 'FullBody') {
      return normEx !== 'Rest' && normEx !== 'Cardio';
    }
    if (normTarget === 'Legs') {
      return normEx === 'Legs' || normEx === 'Glutes';
    }
    return normEx === normTarget || String(exMuscle).toLowerCase().indexOf(String(targetMuscle).toLowerCase()) !== -1;
  }

  /**
   * Lấy danh sách bài tập theo nhóm cơ từ Sheet GYM_EXERCISES
   */
  function getExercisesByMuscleGroup(muscleGroup) {
    try {
      var allRes = getExercises();
      if (!allRes.ok) return allRes;
      var list = allRes.data || [];
      if (!muscleGroup || muscleGroup === 'all' || muscleGroup === 'Tất cả') {
        return GymAI_Validation.success(list);
      }
      var filtered = list.filter(function(ex) {
        return isMuscleMatch(ex.MuscleGroup, muscleGroup);
      });
      return GymAI_Validation.success(filtered);
    } catch (e) {
      return GymAI_Validation.failure('Lỗi lọc bài tập theo nhóm cơ: ' + e.message);
    }
  }

  /**
   * Lấy buổi tập đang hoạt động (in_progress hoặc paused) để phục hồi giao diện khi F5
   */
  function getActiveSession() {
    try {
      var sessions = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_SESSIONS);
      var activeSession = null;
      for (var i = sessions.length - 1; i >= 0; i--) {
        var s = sessions[i];
        var st = String(s.Status).toLowerCase();
        if (st === 'in_progress' || st === 'paused') {
          activeSession = s;
          break;
        }
      }

      if (!activeSession) {
        return GymAI_Validation.success(null);
      }

      // Lấy danh sách các hiệp đã hoàn thành của session này
      var details = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_DETAILS);
      var sessionDetails = details.filter(function(d) {
        return String(d.SessionID) === String(activeSession.SessionID);
      });

      return GymAI_Validation.success({
        session: activeSession,
        details: sessionDetails
      });
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi kiểm tra buổi tập hiện tại: ' + e.message);
    }
  }

  /**
   * Bắt đầu một buổi tập mới
   * Kiểm tra không cho phép tạo 2 buổi tập chạy song song
   */
  function startWorkout(payload) {
    return GymAI_Validation.withLock(function() {
      try {
        var activeRes = getActiveSession();
        if (activeRes.ok && activeRes.data && activeRes.data.session) {
          return GymAI_Validation.failure('Đang có một buổi tập chưa kết thúc (Mã: ' + activeRes.data.session.SessionID + '). Vui lòng tiếp tục hoặc kết thúc buổi tập trước khi bắt đầu buổi mới.');
        }

        var now = new Date();
        var dateStr = GymAI_Validation.formatLocalDate(now);
        var timeStr = GymAI_Validation.formatLocalDateTime(now);
        var sessionId = GymAI_Validation.generateId('SESS');

        var newSession = {
          SessionID: sessionId,
          Date: dateStr,
          StartAt: timeStr,
          EndAt: '',
          PausedSeconds: 0,
          DurationMinutes: 0,
          Status: 'in_progress',
          RPE: '',
          Notes: (payload && payload.Notes ? payload.Notes : ''),
          CreatedAt: timeStr
        };

        GymAI_Database.appendRow(GymAI_Config.SHEETS.WORKOUT_SESSIONS, newSession);
        return GymAI_Validation.success(newSession, { message: 'Đã bắt đầu buổi tập.' });
      } catch (e) {
        return GymAI_Validation.failure('Không thể bắt đầu buổi tập: ' + e.message);
      }
    });
  }

  /**
   * Tạm dừng buổi tập
   */
  function pauseWorkout(sessionId) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!sessionId) throw new Error('Thiếu SessionID.');
        var now = GymAI_Validation.formatLocalDateTime(new Date());
        
        GymAI_Database.updateRow(GymAI_Config.SHEETS.WORKOUT_SESSIONS, 'SessionID', sessionId, {
          Status: 'paused',
          Notes: 'Paused at ' + now
        });
        return GymAI_Validation.success({ SessionID: sessionId, Status: 'paused' });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi tạm dừng buổi tập: ' + e.message);
      }
    });
  }

  /**
   * Tiếp tục buổi tập
   */
  function resumeWorkout(sessionId, addedPausedSeconds) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!sessionId) throw new Error('Thiếu SessionID.');
        var rows = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_SESSIONS);
        var session = null;
        for (var i = 0; i < rows.length; i++) {
          if (String(rows[i].SessionID) === String(sessionId)) {
            session = rows[i];
            break;
          }
        }
        if (!session) throw new Error('Không tìm thấy buổi tập ' + sessionId);

        var currentPaused = parseInt(session.PausedSeconds, 10) || 0;
        var extra = parseInt(addedPausedSeconds, 10) || 0;

        GymAI_Database.updateRow(GymAI_Config.SHEETS.WORKOUT_SESSIONS, 'SessionID', sessionId, {
          Status: 'in_progress',
          PausedSeconds: currentPaused + extra
        });
        return GymAI_Validation.success({ SessionID: sessionId, Status: 'in_progress' });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi tiếp tục buổi tập: ' + e.message);
      }
    });
  }

  /**
   * Ghi nhận một hiệp tập hoàn thành
   */
  function completeSet(payload) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!payload || !payload.SessionID || !payload.ExerciseID) {
          throw new Error('Dữ liệu hiệp tập không hợp lệ (thiếu SessionID hoặc ExerciseID).');
        }

        var setNumber = GymAI_Validation.validatePositiveInt(payload.SetNumber || 1, 'Số hiệp', 1, 30);
        var reps = GymAI_Validation.validatePositiveInt(payload.Reps || 1, 'Số lần lặp (Reps)', 1, 200);
        var weightKg = GymAI_Validation.validateNonNegativeNumber(payload.WeightKg || 0, 'Mức tạ (Kg)', 600);
        var restSeconds = GymAI_Validation.validateNonNegativeNumber(payload.RestSeconds || 60, 'Thời gian nghỉ', 600);
        var rpe = payload.RPE ? GymAI_Validation.validatePositiveInt(payload.RPE, 'RPE', 1, 10) : '';

        var detailRecord = {
          DetailID: GymAI_Validation.generateId('SET'),
          SessionID: payload.SessionID,
          ExerciseID: payload.ExerciseID,
          ExerciseName: payload.ExerciseName || payload.ExerciseID,
          MuscleGroup: payload.MuscleGroup || '',
          SetNumber: setNumber,
          Reps: reps,
          WeightKg: weightKg,
          DurationSeconds: payload.DurationSeconds || 0,
          RestSeconds: restSeconds,
          Completed: true,
          RPE: rpe,
          Notes: (payload.Notes || '').trim()
        };

        GymAI_Database.appendRow(GymAI_Config.SHEETS.WORKOUT_DETAILS, detailRecord);
        return GymAI_Validation.success(detailRecord, { message: 'Đã lưu hiệp tập thành công.' });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi lưu hiệp tập: ' + e.message);
      }
    });
  }

  /**
   * Kết thúc buổi tập và tính toán thời lượng thực tế
   */
  function endWorkout(sessionId, payload) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!sessionId) throw new Error('Thiếu SessionID.');
        var rows = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_SESSIONS);
        var session = null;
        for (var i = 0; i < rows.length; i++) {
          if (String(rows[i].SessionID) === String(sessionId)) {
            session = rows[i];
            break;
          }
        }
        if (!session) throw new Error('Không tìm thấy buổi tập.');

        var now = new Date();
        var endAtStr = GymAI_Validation.formatLocalDateTime(now);
        var startAtDate = new Date(session.StartAt);
        var totalElapsedSeconds = Math.max(0, Math.floor((now.getTime() - startAtDate.getTime()) / 1000));
        
        var pausedSec = parseInt(session.PausedSeconds, 10) || 0;
        if (payload && payload.additionalPausedSeconds) {
          pausedSec += parseInt(payload.additionalPausedSeconds, 10) || 0;
        }

        var activeSeconds = Math.max(0, totalElapsedSeconds - pausedSec);
        var durationMinutes = Math.round((activeSeconds / 60) * 10) / 10;

        var rpe = payload && payload.RPE ? GymAI_Validation.validatePositiveInt(payload.RPE, 'RPE buổi tập', 1, 10) : '';
        var notes = payload && payload.Notes ? payload.Notes.trim() : session.Notes;

        var updated = {
          EndAt: endAtStr,
          PausedSeconds: pausedSec,
          DurationMinutes: durationMinutes,
          Status: 'completed',
          RPE: rpe,
          Notes: notes
        };

        GymAI_Database.updateRow(GymAI_Config.SHEETS.WORKOUT_SESSIONS, 'SessionID', sessionId, updated);

        // Cập nhật tổng hợp ngày
        var sessionDate = String(session.Date);
        GymAI_Analytics.refreshDailySummary(sessionDate);

        return GymAI_Validation.success({
          SessionID: sessionId,
          DurationMinutes: durationMinutes,
          Status: 'completed'
        }, { message: 'Đã hoàn thành và lưu buổi tập.' });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi kết thúc buổi tập: ' + e.message);
      }
    });
  }

  /**
   * Lấy lịch sử các buổi tập
   */
  function getWorkoutHistory(filters) {
    try {
      var sessions = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_SESSIONS);
      var details = GymAI_Database.getRows(GymAI_Config.SHEETS.WORKOUT_DETAILS);

      // Sắp xếp buổi tập giảm dần theo ngày
      sessions.sort(function(a, b) {
        return new Date(b.StartAt).getTime() - new Date(a.StartAt).getTime();
      });

      var limit = filters && filters.limit ? parseInt(filters.limit, 10) : 20;
      var pagedSessions = sessions.slice(0, limit);

      // Gom details theo SessionID
      var detailMap = {};
      for (var d = 0; d < details.length; d++) {
        var dt = details[d];
        if (!detailMap[dt.SessionID]) detailMap[dt.SessionID] = [];
        detailMap[dt.SessionID].push(dt);
      }

      var result = pagedSessions.map(function(s) {
        return {
          session: s,
          details: detailMap[s.SessionID] || []
        };
      });

      return GymAI_Validation.success(result);
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi tải lịch sử buổi tập: ' + e.message);
    }
  }

  return {
    getExercises: getExercises,
    getActiveSession: getActiveSession,
    startWorkout: startWorkout,
    pauseWorkout: pauseWorkout,
    resumeWorkout: resumeWorkout,
    completeSet: completeSet,
    endWorkout: endWorkout,
    getWorkoutHistory: getWorkoutHistory,
    getExercisesByMuscleGroup: getExercisesByMuscleGroup,
    normalizeMuscle: normalizeMuscle,
    isMuscleMatch: isMuscleMatch
  };
})();

/**
 * Các API toàn cục xuất khẩu cho google.script.run
 */
function gymAIGetExercises() {
  return GymAI_WorkoutService.getExercises();
}

function gymAIGetExercisesByMuscleGroup(muscleGroup) {
  return GymAI_WorkoutService.getExercisesByMuscleGroup(muscleGroup);
}

function gymAIGetActiveSession() {
  return GymAI_WorkoutService.getActiveSession();
}

function gymAIStartWorkout(payload) {
  return GymAI_WorkoutService.startWorkout(payload);
}

function gymAIPauseWorkout(sessionId) {
  return GymAI_WorkoutService.pauseWorkout(sessionId);
}

function gymAIResumeWorkout(sessionId, addedPausedSeconds) {
  return GymAI_WorkoutService.resumeWorkout(sessionId, addedPausedSeconds);
}

function gymAICompleteSet(payload) {
  return GymAI_WorkoutService.completeSet(payload);
}

function gymAIEndWorkout(sessionId, payload) {
  return GymAI_WorkoutService.endWorkout(sessionId, payload);
}

function gymAIGetWorkoutHistory(filters) {
  return GymAI_WorkoutService.getWorkoutHistory(filters);
}
