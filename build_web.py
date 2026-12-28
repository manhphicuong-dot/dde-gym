#!/usr/bin/env python3
"""
Bundle GymAI_Index.html + GymAI_Styles.html + GymAI_Client.html
into a standalone static web app (index.html & docs/index.html) for GitHub Pages.
"""
import os

WEB_SHIM = """<script>
(function() {
  if (typeof google !== 'undefined' && google.script && google.script.run) return;

  var STORE_KEY = 'GYM_AI_WEB_DATA_V1';

  function getTodayStr() {
    var d = new Date();
    var m = (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1);
    var day = (d.getDate() < 10 ? '0' : '') + d.getDate();
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function getWeekDays() {
    var now = new Date();
    var day = now.getDay(); // 0=Sun..6=Sat
    var diffToMon = (day === 0 ? -6 : 1 - day);
    var monday = new Date(now);
    monday.setDate(now.getDate() + diffToMon);
    var todayStr = getTodayStr();
    var out = [];
    for (var i = 0; i < 7; i++) {
      var d = new Date(monday);
      d.setDate(monday.getDate() + i);
      var m = (d.getMonth() + 1 < 10 ? '0' : '') + (d.getMonth() + 1);
      var dd = (d.getDate() < 10 ? '0' : '') + d.getDate();
      var ds = d.getFullYear() + '-' + m + '-' + dd;
      out.push({ date: ds, isToday: ds === todayStr });
    }
    return out;
  }

  function defaultState() {
    var days = getWeekDays();
    var muscles = ['Legs', 'Chest', 'Rest', 'Glutes', 'Back', 'Cardio', 'Rest'];
    var sampleExercises = [
      [
        { exerciseId: 'EX_SQUAT', exerciseName: 'Barbell Squat', muscleGroup: 'Legs', sets: 4, reps: '6-8', weightKg: 40, notes: '10kg mỗi bên (+ thanh đòn)', videoUrl: 'https://www.youtube.com/results?search_query=barbell+squat+form' },
        { exerciseId: 'EX_LEGPRESS', exerciseName: 'Leg Press', muscleGroup: 'Legs', sets: 3, reps: '12', weightKg: 30, notes: '15kg mỗi bên', videoUrl: 'https://www.youtube.com/results?search_query=leg+press+form' },
        { exerciseId: 'EX_LEGEXT', exerciseName: 'Leg Extension', muscleGroup: 'Legs', sets: 3, reps: '12', weightKg: 35, notes: 'Kiểm soát nhịp xuống', videoUrl: '' }
      ],
      [
        { exerciseId: 'EX_BENCH', exerciseName: 'Bench Press', muscleGroup: 'Chest', sets: 4, reps: '8', weightKg: 30, notes: '5kg mỗi bên (+ thanh đòn)', videoUrl: '' },
        { exerciseId: 'EX_INCLINE', exerciseName: 'Incline Dumbbell Press', muscleGroup: 'Chest', sets: 3, reps: '12', weightKg: 10, notes: '10kg mỗi tay', videoUrl: '' },
        { exerciseId: 'EX_ABS', exerciseName: 'Gập bụng (Crunches)', muscleGroup: 'Core', sets: 4, reps: '20', weightKg: 0, notes: 'Bodyweight', videoUrl: '' }
      ],
      [],
      [
        { exerciseId: 'EX_HIP', exerciseName: 'Hip Thrust', muscleGroup: 'Glutes', sets: 3, reps: '12', weightKg: 40, notes: '10kg mỗi bên (+ thanh đòn)', videoUrl: '' },
        { exerciseId: 'EX_RDL', exerciseName: 'Romanian Deadlift', muscleGroup: 'Glutes', sets: 3, reps: '10', weightKg: 30, notes: 'Giữ lưng thẳng', videoUrl: '' }
      ],
      [
        { exerciseId: 'EX_LAT', exerciseName: 'Lat Pulldown', muscleGroup: 'Back', sets: 3, reps: '12', weightKg: 40, notes: 'Kéo sát ngực trên', videoUrl: '' },
        { exerciseId: 'EX_ROW', exerciseName: 'Seated Cable Row', muscleGroup: 'Back', sets: 3, reps: '12', weightKg: 35, notes: 'Siết bả vai', videoUrl: '' }
      ],
      [
        { exerciseId: 'EX_TREAD', exerciseName: 'Incline Treadmill Walk', muscleGroup: 'Cardio', sets: 1, reps: '30 phút', weightKg: 0, notes: 'Độ dốc 10%, tốc độ 4.5', videoUrl: '' },
        { exerciseId: 'EX_JUMP', exerciseName: 'Jump Rope (Nhảy dây)', muscleGroup: 'Cardio', sets: 5, reps: '2 phút', weightKg: 0, notes: 'Nghỉ 45s giữa hiệp', videoUrl: '' }
      ],
      []
    ];

    var weeklyPlan = {};
    days.forEach(function(d, idx) {
      weeklyPlan[d.date] = {
        date: d.date,
        isToday: d.isToday,
        muscleGroup: muscles[idx],
        isRestDay: muscles[idx] === 'Rest',
        exercises: sampleExercises[idx] || []
      };
    });

    return {
      profile: {
        FullName: 'Kim Tra',
        Sex: 'Nam',
        BirthDate: '1991-01-01',
        HeightCm: 173,
        GoalWeightKg: 75,
        ActivityLevel: 'moderate',
        GoalType: 'fat_loss'
      },
      settings: {
        GEMINI_API_KEY: '',
        GEMINI_MODEL: 'gemini-2.5-flash'
      },
      bodyLogs: [
        { BodyLogID: 'BODY_1', DateTime: getTodayStr() + ' 07:00:00', WeightKg: 84, HeightCm: 173, WaistCm: 92, SleepHours: 7, MuscleSoreness: 2, EnergyLevel: 4, Notes: 'Khởi tạo' }
      ],
      foodLogs: [],
      workoutHistory: [],
      activeSession: null,
      exercises: [
        { ExerciseID: 'EX_SQUAT', ExerciseName: 'Barbell Squat', MuscleGroup: 'Legs', Equipment: 'Barbell', DefaultSets: 4, DefaultReps: '6-8', DefaultWeightKg: 40 },
        { ExerciseID: 'EX_LEGPRESS', ExerciseName: 'Leg Press', MuscleGroup: 'Legs', Equipment: 'Machine', DefaultSets: 3, DefaultReps: '12', DefaultWeightKg: 30 },
        { ExerciseID: 'EX_LEGEXT', ExerciseName: 'Leg Extension', MuscleGroup: 'Legs', Equipment: 'Machine', DefaultSets: 3, DefaultReps: '12', DefaultWeightKg: 35 },
        { ExerciseID: 'EX_BENCH', ExerciseName: 'Bench Press', MuscleGroup: 'Chest', Equipment: 'Barbell', DefaultSets: 4, DefaultReps: '8', DefaultWeightKg: 30 },
        { ExerciseID: 'EX_INCLINE', ExerciseName: 'Incline Dumbbell Press', MuscleGroup: 'Chest', Equipment: 'Dumbbell', DefaultSets: 3, DefaultReps: '12', DefaultWeightKg: 10 },
        { ExerciseID: 'EX_HIP', ExerciseName: 'Hip Thrust', MuscleGroup: 'Glutes', Equipment: 'Barbell', DefaultSets: 3, DefaultReps: '12', DefaultWeightKg: 40 },
        { ExerciseID: 'EX_RDL', ExerciseName: 'Romanian Deadlift', MuscleGroup: 'Glutes', Equipment: 'Barbell', DefaultSets: 3, DefaultReps: '10', DefaultWeightKg: 30 },
        { ExerciseID: 'EX_LAT', ExerciseName: 'Lat Pulldown', MuscleGroup: 'Back', Equipment: 'Cable', DefaultSets: 3, DefaultReps: '12', DefaultWeightKg: 40 },
        { ExerciseID: 'EX_ROW', ExerciseName: 'Seated Cable Row', MuscleGroup: 'Back', Equipment: 'Cable', DefaultSets: 3, DefaultReps: '12', DefaultWeightKg: 35 },
        { ExerciseID: 'EX_ABS', ExerciseName: 'Gập bụng (Crunches)', MuscleGroup: 'Core', Equipment: 'Bodyweight', DefaultSets: 4, DefaultReps: '20', DefaultWeightKg: 0 },
        { ExerciseID: 'EX_TREAD', ExerciseName: 'Incline Treadmill Walk', MuscleGroup: 'Cardio', Equipment: 'Treadmill', DefaultSets: 1, DefaultReps: '30 phút', DefaultWeightKg: 0 },
        { ExerciseID: 'EX_JUMP', ExerciseName: 'Jump Rope (Nhảy dây)', MuscleGroup: 'Cardio', Equipment: 'Rope', DefaultSets: 5, DefaultReps: '2 phút', DefaultWeightKg: 0 }
      ],
      weeklyPlan: weeklyPlan
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && parsed.weeklyPlan) return parsed;
      }
    } catch (e) {}
    var st = defaultState();
    saveState(st);
    return st;
  }

  function saveState(st) {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(st)); } catch (e) {}
  }

  function ok(data) {
    return { ok: true, data: data, meta: { timestamp: new Date().toISOString() } };
  }

  function calcNutritionSummary(st, dateStr) {
    var dStr = dateStr || getTodayStr();
    var w = (st.bodyLogs && st.bodyLogs.length) ? (parseFloat(st.bodyLogs[st.bodyLogs.length - 1].WeightKg) || 84) : 84;
    var h = (st.profile && parseFloat(st.profile.HeightCm)) || 173;
    var bmr = Math.round(10 * w + 6.25 * h - 5 * 35 + 5);
    var tdee = Math.round(bmr * 1.55);
    var targetCal = Math.max(bmr, tdee - 450);
    var protTarget = Math.round(w * 2);
    var fatTarget = Math.round(w * 0.8);
    var carbsTarget = Math.max(60, Math.round((targetCal - protTarget * 4 - fatTarget * 9) / 4));

    var meals = { breakfast: [], lunch: [], dinner: [], snack: [] };
    var totals = { calories: 0, protein: 0, carbs: 0, fat: 0 };
    (st.foodLogs || []).forEach(function(item) {
      if ((item.DateTime || '').substring(0, 10) === dStr) {
        totals.calories += Number(item.Calories) || 0;
        totals.protein += Number(item.ProteinG) || 0;
        totals.carbs += Number(item.CarbsG) || 0;
        totals.fat += Number(item.FatG) || 0;
        var m = (item.MealType || 'snack').toLowerCase();
        if (!meals[m]) meals[m] = [];
        meals[m].push(item);
      }
    });
    totals.calories = Math.round(totals.calories);
    totals.protein = Math.round(totals.protein * 10) / 10;
    totals.carbs = Math.round(totals.carbs * 10) / 10;
    totals.fat = Math.round(totals.fat * 10) / 10;

    return {
      date: dStr,
      totals: totals,
      targets: {
        calorieTarget: targetCal,
        minCalories: bmr,
        tdee: tdee,
        proteinTargetG: protTarget,
        carbsTargetG: carbsTarget,
        fatTargetG: fatTarget,
        currentWeight: w,
        heightCm: h,
        age: 35,
        goalType: (st.profile && st.profile.GoalType) || 'fat_loss'
      },
      meals: meals
    };
  }

  function estimateFoodLocal(q) {
    var s = String(q || '').toLowerCase();
    if (s.indexOf('phở') !== -1) {
      return { foodId: 'AI_PHO', foodName: 'Phở bò tái (Ít bánh, nhiều thịt)', servingQuantity: 1, servingUnit: 'bát', caloriesPerServing: 420, proteinPerServing: 38, carbsPerServing: 35, fatPerServing: 10, fiberPerServing: 3, dietScore: 'Rất tốt cho Diet (High Protein)', dietAdvice: 'Ưu tiên nước dùng trong, hạn chế nước béo và ăn kèm nhiều rau giá.' };
    }
    if (s.indexOf('ức gà') !== -1) {
      return { foodId: 'AI_GA', foodName: 'Ức gà áp chảo + Khoai lang', servingQuantity: 1, servingUnit: 'phần', caloriesPerServing: 380, proteinPerServing: 44, carbsPerServing: 36, fatPerServing: 6, fiberPerServing: 4, dietScore: 'Rất tốt cho Diet (High Protein)', dietAdvice: 'Bữa ăn chuẩn tăng cơ giảm mỡ, giàu đạm nạc và tinh bột hấp thu chậm.' };
    }
    if (s.indexOf('trứng') !== -1) {
      return { foodId: 'AI_TRUNG', foodName: 'Trứng luộc + Bánh mì đen', servingQuantity: 1, servingUnit: 'phần', caloriesPerServing: 245, proteinPerServing: 16, carbsPerServing: 20, fatPerServing: 11, fiberPerServing: 3, dietScore: 'Rất tốt cho Diet', dietAdvice: 'Bữa sáng gọn nhẹ, đủ đạm và chất béo tốt giúp no lâu.' };
    }
    if (s.indexOf('whey') !== -1 || s.indexOf('chuối') !== -1) {
      return { foodId: 'AI_WHEY', foodName: 'Whey Protein + Chuối', servingQuantity: 1, servingUnit: 'ly', caloriesPerServing: 230, proteinPerServing: 26, carbsPerServing: 27, fatPerServing: 2, fiberPerServing: 3, dietScore: 'Rất tốt cho Diet (High Protein)', dietAdvice: 'Hấp thu nhanh, rất hợp uống trước hoặc ngay sau buổi tập.' };
    }
    if (s.indexOf('cơm tấm') !== -1) {
      return { foodId: 'AI_COMTAM', foodName: 'Cơm tấm sườn (Ít cơm)', servingQuantity: 1, servingUnit: 'đĩa', caloriesPerServing: 540, proteinPerServing: 32, carbsPerServing: 58, fatPerServing: 18, fiberPerServing: 3, dietScore: 'Phù hợp vừa phải (Kiểm soát khẩu phần)', dietAdvice: 'Bỏ mỡ hành, giảm bớt cơm trắng và ăn thêm dưa leo cà chua.' };
    }
    return { foodId: 'AI_' + Date.now(), foodName: q, servingQuantity: 1, servingUnit: 'phần', caloriesPerServing: 350, proteinPerServing: 25, carbsPerServing: 38, fatPerServing: 10, fiberPerServing: 3, dietScore: 'Phù hợp vừa phải', dietAdvice: 'Cân đối tổng calo ngày và ưu tiên thêm rau xanh để no lâu.' };
  }

  var api = {
    gymAIGetWeeklyPlan: function() {
      var st = loadState();
      var days = getWeekDays().map(function(d) {
        var existing = st.weeklyPlan[d.date];
        if (existing) { existing.isToday = d.isToday; return existing; }
        return { date: d.date, isToday: d.isToday, muscleGroup: 'Rest', isRestDay: true, exercises: [] };
      });
      return ok({ startDate: days[0].date, endDate: days[6].date, days: days });
    },
    gymAIGetWeeklyPlans: function() { return api.gymAIGetWeeklyPlan(); },
    gymAIUpdateDayMuscleGroup: function(dateStr, muscle) {
      var st = loadState();
      if (!st.weeklyPlan[dateStr]) st.weeklyPlan[dateStr] = { date: dateStr, muscleGroup: muscle, exercises: [] };
      st.weeklyPlan[dateStr].muscleGroup = muscle;
      st.weeklyPlan[dateStr].isRestDay = (muscle === 'Rest');
      saveState(st);
      return ok(st.weeklyPlan[dateStr]);
    },
    gymAISaveDayPlan: function(payload) {
      var st = loadState();
      if (payload && payload.date) {
        st.weeklyPlan[payload.date] = payload;
        saveState(st);
      }
      return ok(payload);
    },
    gymAIGetExercises: function() { return ok(loadState().exercises); },
    gymAIGetFoodDb: function() { return ok([]); },
    gymAIGetNutritionSummary: function(dateStr) { return ok(calcNutritionSummary(loadState(), dateStr)); },
    gymAIEstimateFood: function(q) { return ok(estimateFoodLocal(q)); },
    gymAISaveFoodLog: function(payload) {
      var st = loadState();
      var now = new Date();
      var dt = getTodayStr() + ' ' + now.toTimeString().slice(0, 8);
      var rec = Object.assign({ FoodLogID: 'FOOD_' + Date.now(), DateTime: dt }, payload);
      st.foodLogs.push(rec);
      saveState(st);
      var sum = calcNutritionSummary(st, getTodayStr());
      rec.dayTotalCalories = sum.totals.calories;
      rec.nutritionSummary = sum;
      return ok(rec);
    },
    gymAIDeleteFoodLog: function(id) {
      var st = loadState();
      st.foodLogs = (st.foodLogs || []).filter(function(f) { return f.FoodLogID !== id; });
      saveState(st);
      return ok({ deleted: true });
    },
    gymAIGetActiveSession: function() { return ok(loadState().activeSession); },
    gymAIStartWorkout: function(payload) {
      var st = loadState();
      var sess = { SessionID: 'SESS_' + Date.now(), Date: getTodayStr(), StartAt: new Date().toISOString(), Status: 'in_progress', Notes: (payload && payload.Notes) || '' };
      st.activeSession = { session: sess, details: [] };
      saveState(st);
      return ok(st.activeSession);
    },
    gymAICompleteSet: function(payload) {
      var st = loadState();
      if (st.activeSession) {
        st.activeSession.details.push(Object.assign({ DetailID: 'DET_' + Date.now(), Completed: true }, payload));
        saveState(st);
      }
      return ok(st.activeSession);
    },
    gymAIPauseWorkout: function() {
      var st = loadState();
      if (st.activeSession) { st.activeSession.session.Status = 'paused'; saveState(st); }
      return ok(st.activeSession);
    },
    gymAIResumeWorkout: function() {
      var st = loadState();
      if (st.activeSession) { st.activeSession.session.Status = 'in_progress'; saveState(st); }
      return ok(st.activeSession);
    },
    gymAIEndWorkout: function() {
      var st = loadState();
      if (st.activeSession) {
        st.activeSession.session.Status = 'completed';
        st.activeSession.session.DurationMinutes = 45;
        st.workoutHistory.unshift(st.activeSession);
        st.activeSession = null;
        saveState(st);
      }
      return ok({ ended: true });
    },
    gymAIGetWorkoutHistory: function() { return ok(loadState().workoutHistory || []); },
    gymAIGetBodyHistory: function() { return ok(loadState().bodyLogs || []); },
    gymAISaveBodyLog: function(payload) {
      var st = loadState();
      var rec = Object.assign({ BodyLogID: 'BODY_' + Date.now(), DateTime: getTodayStr() + ' 08:00:00' }, payload);
      st.bodyLogs.push(rec);
      saveState(st);
      return ok(rec);
    },
    gymAIGetProfile: function() { return ok(loadState().profile); },
    gymAISaveProfile: function(p) { var st = loadState(); st.profile = Object.assign(st.profile, p); saveState(st); return ok(st.profile); },
    gymAIGetSettings: function() { return ok(loadState().settings); },
    gymAISaveSettings: function(s) { var st = loadState(); st.settings = Object.assign(st.settings, s); saveState(st); return ok(st.settings); },
    gymAIGetDashboard: function() {
      var st = loadState();
      var sum = calcNutritionSummary(st, getTodayStr());
      var latestBody = st.bodyLogs[st.bodyLogs.length - 1] || { WeightKg: 84 };
      return ok({
        currentWeight: latestBody.WeightKg,
        goalWeight: st.profile.GoalWeightKg || 75,
        todayCalories: sum.totals.calories,
        calorieTarget: sum.targets.calorieTarget,
        todayProtein: sum.totals.protein,
        proteinTarget: sum.targets.proteinTargetG,
        workoutsThisWeek: (st.workoutHistory || []).length,
        weightSeries: (st.bodyLogs || []).map(function(b) { return { date: b.DateTime.substring(0, 10), weight: b.WeightKg }; })
      });
    },
    gymAIGetReports: function() { return api.gymAIGetDashboard(); },
    gymAIGetPlanVsActual: function() { return ok({ planned: 4, completed: (loadState().workoutHistory || []).length }); },
    gymAIGetExerciseInstructionAI: function(name, muscle) {
      var n = String(name || '').toLowerCase();
      if (n.indexOf('squat') !== -1) {
        return ok('1. Đặt thanh đòn lên cầu vai (tránh đè vào đốt sống cổ), hai chân rộng bằng vai, mũi chân xoay nhẹ 15–30°.\\n2. Hít sâu, gồng chặt cơ bụng (bracing), đẩy hông ra sau và hạ người xuống đến khi đùi song song sàn.\\n3. Đầu gối mở theo hướng mũi chân, lưng giữ thẳng tự nhiên.\\n4. Đạp mạnh gót chân đứng lên và thở ra ở nửa trên chuyển động.');
      }
      if (n.indexOf('bench') !== -1) {
        return ok('1. Nằm trên ghế phẳng, mắt thẳng dưới thanh đòn, ép chặt bả vai xuống ghế.\\n2. Hai tay nắm rộng hơn vai một chút, hạ thanh đòn chậm có kiểm soát xuống ngang ngực giữa (cùi chỏ khép ~45°).\\n3. Hít vào khi hạ tạ, chạm nhẹ ngực rồi đẩy mạnh thẳng lên và thở ra.');
      }
      if (n.indexOf('hip thrust') !== -1) {
        return ok('1. Tựa phần dưới bả vai lên mép ghế, đặt thanh tạ có đệm ngang nếp gấp hông.\\n2. Gập gối sao cho cẳng chân vuông góc với sàn ở điểm cao nhất.\\n3. Đẩy hông lên cao, siết chặt cơ mông 1–2 giây ở đỉnh và thở ra, tránh ưỡn thắt lưng.');
      }
      return ok('1. Tư thế chuẩn bị (' + (muscle || 'Gym') + '): Giữ cột sống trung lập, mở ngực và gồng chặt cơ lõi trước khi bắt đầu.\\n2. Pha hạ tạ (Eccentric): Hạ chậm 2–3 giây và hít sâu bằng mũi để kiểm soát cơ mục tiêu.\\n3. Pha đẩy/kéo (Concentric): Phát lực dứt khoát, thở ra đều và tránh dùng đà hoặc khóa khớp ở điểm cuối.');
    },
    gymAIGenerateExercisesForSheet: function(muscle, count) {
      var st = loadState();
      var pool = {
        Chest: [
          { ExerciseName: 'Dumbbell Flyes', Equipment: 'Dumbbell', DefaultSets: 3, DefaultReps: '12' },
          { ExerciseName: 'Cable Crossover', Equipment: 'Cable', DefaultSets: 3, DefaultReps: '15' },
          { ExerciseName: 'Decline Barbell Press', Equipment: 'Barbell', DefaultSets: 3, DefaultReps: '10' },
          { ExerciseName: 'Dips for Chest', Equipment: 'Bodyweight', DefaultSets: 3, DefaultReps: '12' },
          { ExerciseName: 'Chest Machine Press', Equipment: 'Machine', DefaultSets: 3, DefaultReps: '12' }
        ],
        Back: [
          { ExerciseName: 'One-arm Dumbbell Row', Equipment: 'Dumbbell', DefaultSets: 3, DefaultReps: '12' },
          { ExerciseName: 'T-Bar Row', Equipment: 'Barbell', DefaultSets: 3, DefaultReps: '10' },
          { ExerciseName: 'Straight-arm Pulldown', Equipment: 'Cable', DefaultSets: 3, DefaultReps: '15' },
          { ExerciseName: 'Pull-ups / Chin-ups', Equipment: 'Bodyweight', DefaultSets: 3, DefaultReps: '8-10' }
        ],
        Legs: [
          { ExerciseName: 'Bulgarian Split Squat', Equipment: 'Dumbbell', DefaultSets: 3, DefaultReps: '10' },
          { ExerciseName: 'Lying Leg Curl', Equipment: 'Machine', DefaultSets: 3, DefaultReps: '12' },
          { ExerciseName: 'Walking Lunges', Equipment: 'Dumbbell', DefaultSets: 3, DefaultReps: '12' },
          { ExerciseName: 'Standing Calf Raises', Equipment: 'Machine', DefaultSets: 4, DefaultReps: '15' }
        ],
        Glutes: [
          { ExerciseName: 'Cable Kickbacks', Equipment: 'Cable', DefaultSets: 3, DefaultReps: '15' },
          { ExerciseName: 'Sumo Squat', Equipment: 'Dumbbell', DefaultSets: 3, DefaultReps: '12' },
          { ExerciseName: 'Hip Abduction Machine', Equipment: 'Machine', DefaultSets: 3, DefaultReps: '15' },
          { ExerciseName: 'Step-ups', Equipment: 'Dumbbell', DefaultSets: 3, DefaultReps: '12' }
        ],
        Shoulders: [
          { ExerciseName: 'Overhead Dumbbell Press', Equipment: 'Dumbbell', DefaultSets: 4, DefaultReps: '10' },
          { ExerciseName: 'Lateral Raises', Equipment: 'Dumbbell', DefaultSets: 4, DefaultReps: '15' },
          { ExerciseName: 'Face Pull', Equipment: 'Cable', DefaultSets: 3, DefaultReps: '15' },
          { ExerciseName: 'Rear Delt Flyes', Equipment: 'Machine', DefaultSets: 3, DefaultReps: '15' }
        ],
        Arms: [
          { ExerciseName: 'Dumbbell Biceps Curl', Equipment: 'Dumbbell', DefaultSets: 3, DefaultReps: '12' },
          { ExerciseName: 'Hammer Curl', Equipment: 'Dumbbell', DefaultSets: 3, DefaultReps: '12' },
          { ExerciseName: 'Triceps Rope Pushdown', Equipment: 'Cable', DefaultSets: 3, DefaultReps: '15' },
          { ExerciseName: 'Overhead Triceps Extension', Equipment: 'Dumbbell', DefaultSets: 3, DefaultReps: '12' }
        ],
        Core: [
          { ExerciseName: 'Plank', Equipment: 'Bodyweight', DefaultSets: 3, DefaultReps: '60s' },
          { ExerciseName: 'Hanging Leg Raises', Equipment: 'Bodyweight', DefaultSets: 3, DefaultReps: '12' },
          { ExerciseName: 'Cable Woodchoppers', Equipment: 'Cable', DefaultSets: 3, DefaultReps: '15' },
          { ExerciseName: 'Russian Twist', Equipment: 'Bodyweight', DefaultSets: 3, DefaultReps: '20' }
        ],
        Cardio: [
          { ExerciseName: 'HIIT Stationary Bike', Equipment: 'Bike', DefaultSets: 1, DefaultReps: '20 phút' },
          { ExerciseName: 'Rowing Machine', Equipment: 'Machine', DefaultSets: 1, DefaultReps: '15 phút' },
          { ExerciseName: 'Stairmaster', Equipment: 'Machine', DefaultSets: 1, DefaultReps: '20 phút' }
        ]
      };
      var mKey = muscle || 'Chest';
      var candidates = pool[mKey] || pool.Chest;
      var existingNames = {};
      (st.exercises || []).forEach(function(e) {
        existingNames[String(e.ExerciseName || e.Name || '').toLowerCase()] = true;
      });
      var added = [];
      var maxN = parseInt(count, 10) || 4;
      for (var i = 0; i < candidates.length && added.length < maxN; i++) {
        var c = candidates[i];
        if (!existingNames[c.ExerciseName.toLowerCase()]) {
          var newEx = {
            ExerciseID: 'EX_AI_' + Date.now() + '_' + i,
            ExerciseName: c.ExerciseName,
            MuscleGroup: mKey,
            Equipment: c.Equipment,
            DefaultSets: c.DefaultSets,
            DefaultReps: c.DefaultReps,
            DefaultWeightKg: 0
          };
          st.exercises.push(newEx);
          added.push(newEx);
        }
      }
      saveState(st);
      return ok({ added: added });
    },
    gymAIDbSetup: function() { return ok({ initialized: true }); }
  };

  function makeRunner(successCb, failureCb) {
    return new Proxy({}, {
      get: function(_, prop) {
        if (prop === 'withSuccessHandler') {
          return function(fn) { return makeRunner(fn, failureCb); };
        }
        if (prop === 'withFailureHandler') {
          return function(fn) { return makeRunner(successCb, fn); };
        }
        return function() {
          var args = Array.prototype.slice.call(arguments);
          var gasUrl = '';
          try { gasUrl = localStorage.getItem('GYM_AI_GAS_WEBAPP_URL') || ''; } catch (e) {}
          if (gasUrl && gasUrl.indexOf('https://script.google.com/') === 0 && typeof fetch === 'function') {
            fetch(gasUrl, {
              method: 'POST',
              body: JSON.stringify({ action: prop, args: args })
            })
            .then(function(r) { return r.json(); })
            .then(function(json) {
              if (successCb) successCb(json);
            })
            .catch(function(err) {
              if (failureCb) failureCb(err);
            });
            return;
          }
          setTimeout(function() {
            try {
              var fn = api[prop];
              var result = fn ? fn.apply(null, args) : ok(null);
              if (successCb) successCb(result);
            } catch (err) {
              if (failureCb) failureCb(err);
            }
          }, 80);
        };
      }
    });
  }

  window.google = {
    script: {
      run: makeRunner(null, null)
    }
  };
})();
</script>
"""

def main():
    root = os.path.dirname(os.path.abspath(__file__))
    with open(os.path.join(root, 'GymAI_Index.html'), 'r', encoding='utf-8') as f:
        index_html = f.read()
    with open(os.path.join(root, 'GymAI_Styles.html'), 'r', encoding='utf-8') as f:
        styles_html = f.read()
    with open(os.path.join(root, 'GymAI_Client.html'), 'r', encoding='utf-8') as f:
        client_html = f.read()

    bundled = index_html.replace("<?!= include('GymAI_Styles'); ?>", styles_html)
    bundled = bundled.replace("<?!= include('GymAI_Client'); ?>", WEB_SHIM + "\n" + client_html)

    os.makedirs(os.path.join(root, 'docs'), exist_ok=True)
    for out_path in [os.path.join(root, 'index.html'), os.path.join(root, 'docs', 'index.html')]:
        with open(out_path, 'w', encoding='utf-8') as f:
            f.write(bundled)
        print(f"Generated {out_path} ({len(bundled)} bytes)")

if __name__ == '__main__':
    main()
