/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_PTTemplate.gs
 * Chức năng: Lưu trữ cấu trúc Lịch tập PT nền tảng bất biến.
 * Quy tắc: AI không được tự ý xóa hoặc thay thế toàn bộ chương trình tập gốc của PT.
 */

var GymAI_PTTemplate = (function() {

  /**
   * Cấu hình Lịch PT nền tảng cho 7 ngày trong tuần
   * dayIndex: 0 = Thứ Hai, 1 = Thứ Ba, 2 = Thứ Tư, 3 = Thứ Năm, 4 = Thứ Sáu, 5 = Thứ Bảy, 6 = Chủ Nhật
   */
  var BASE_SCHEDULE = [
    // 0: THỨ HAI — LEGS A
    {
      dayIndex: 0,
      dayOfWeek: 'Thứ Hai',
      muscleGroup: 'Legs & Quads/Hamstrings',
      workoutType: 'Legs A',
      isRestDay: false,
      estimatedDurationMinutes: 65,
      calorieTarget: 1900,
      proteinTargetG: 135,
      exercises: [
        {
          exerciseId: 'EX_LEGS_01',
          exerciseName: 'Squat',
          muscleGroup: 'Legs',
          sets: 4,
          reps: 6,
          weightKg: '10 kg mỗi bên (+ thanh đòn)',
          weightNotes: '10 kg mỗi bên',
          isWeightConfirmed: true,
          restSeconds: 90,
          targetRpe: 8,
          notes: 'Khóa chặt cơ core, giữ gót chân vững.'
        },
        {
          exerciseId: 'EX_LEGS_04',
          exerciseName: 'Leg Press',
          muscleGroup: 'Legs',
          sets: 3,
          reps: 12,
          weightKg: '15 kg mỗi bên',
          weightNotes: '15 kg mỗi bên',
          isWeightConfirmed: true,
          restSeconds: 75,
          targetRpe: 8,
          notes: 'Hạ sâu gập gối 90 độ, không khóa khớp gối.'
        },
        {
          exerciseId: 'EX_LEGS_05',
          exerciseName: 'Leg Extension',
          muscleGroup: 'Legs',
          sets: 3,
          reps: 12, // 12-15 reps
          weightKg: 'Mức tạ xác định thực tế',
          weightNotes: 'Chưa xác nhận mức tạ cố định',
          isWeightConfirmed: false,
          restSeconds: 60,
          targetRpe: 8,
          notes: 'Siết đùi trước 1 giây ở đỉnh chuyển động.'
        },
        {
          exerciseId: 'EX_LEGS_06',
          exerciseName: 'Leg Curl',
          muscleGroup: 'Legs',
          sets: 3,
          reps: 12,
          weightKg: 'Mức tạ xác định thực tế',
          weightNotes: 'Chưa xác nhận mức tạ cố định',
          isWeightConfirmed: false,
          restSeconds: 60,
          targetRpe: 8,
          notes: 'Gập đùi sau kiểm soát chuyển động.'
        }
      ],
      recoveryAdvice: 'Uống đủ nước, giãn cơ đùi trước và đùi sau sau buổi tập.'
    },

    // 1: THỨ BA — UPPER A
    {
      dayIndex: 1,
      dayOfWeek: 'Thứ Ba',
      muscleGroup: 'Chest, Back, Arms, Core',
      workoutType: 'Upper A',
      isRestDay: false,
      estimatedDurationMinutes: 60,
      calorieTarget: 1850,
      proteinTargetG: 135,
      exercises: [
        {
          exerciseId: 'EX_CHEST_01',
          exerciseName: 'Bench Press',
          muscleGroup: 'Chest',
          sets: 4,
          reps: 6,
          weightKg: '5 kg mỗi bên (+ thanh đòn)',
          weightNotes: '5 kg mỗi bên',
          isWeightConfirmed: true,
          restSeconds: 90,
          targetRpe: 8,
          notes: 'Hạ thanh đòn chạm nhẹ ngực, cổ tay thẳng.'
        },
        {
          exerciseId: 'EX_CHEST_02',
          exerciseName: 'Incline Dumbbell Press',
          muscleGroup: 'Chest',
          sets: 3,
          reps: 12,
          weightKg: '10 kg mỗi tay',
          weightNotes: '10 kg mỗi tay',
          isWeightConfirmed: true,
          restSeconds: 75,
          targetRpe: 8,
          notes: 'Ghế dốc 30-45 độ, mở ngực.'
        },
        {
          exerciseId: 'EX_BACK_04',
          exerciseName: 'Cable Row',
          muscleGroup: 'Back',
          sets: 3,
          reps: 15,
          weightKg: 'Mức tạ cần xác nhận',
          weightNotes: 'Chưa xác nhận mức tạ cố định',
          isWeightConfirmed: false,
          restSeconds: 60,
          targetRpe: 7,
          notes: 'Kéo về bụng dưới, ép chặt bả vai.'
        },
        {
          exerciseId: 'EX_ARMS_03',
          exerciseName: 'Dumbbell Biceps Curl',
          muscleGroup: 'Arms',
          sets: 3,
          reps: 15,
          weightKg: '5 kg mỗi tay',
          weightNotes: '5 kg mỗi tay',
          isWeightConfirmed: true,
          restSeconds: 60,
          targetRpe: 8,
          notes: 'Cố định cùi chỏ sát sườn.'
        },
        {
          exerciseId: 'EX_CORE_02',
          exerciseName: 'Abs (Gập bụng / Crunches)',
          muscleGroup: 'Core',
          sets: 4,
          reps: 20,
          weightKg: 'Bodyweight',
          weightNotes: 'Trọng lượng cơ thể',
          isWeightConfirmed: true,
          restSeconds: 45,
          targetRpe: 8,
          notes: 'Thở ra khi cuộn bụng.'
        }
      ],
      recoveryAdvice: 'Bổ sung đủ protein sau buổi tập để tái tạo nhóm cơ thân trên.'
    },

    // 2: THỨ TƯ — NGHỈ
    {
      dayIndex: 2,
      dayOfWeek: 'Thứ Tư',
      muscleGroup: 'Rest & Recovery',
      workoutType: 'Nghỉ phục hồi',
      isRestDay: true,
      estimatedDurationMinutes: 0,
      calorieTarget: 1750,
      proteinTargetG: 120,
      exercises: [],
      recoveryAdvice: 'Nghỉ tập tạ hoặc vận động nhẹ tùy thể trạng. Đi bộ nhẹ 20-30 phút nếu cảm thấy khỏe khoắn.'
    },

    // 3: THỨ NĂM — LEGS B
    {
      dayIndex: 3,
      dayOfWeek: 'Thứ Năm',
      muscleGroup: 'Posterior Chain, Glutes, Quads',
      workoutType: 'Legs B',
      isRestDay: false,
      estimatedDurationMinutes: 65,
      calorieTarget: 1900,
      proteinTargetG: 135,
      exercises: [
        {
          exerciseId: 'EX_BACK_05',
          exerciseName: 'Block Pull',
          muscleGroup: 'Back/Legs',
          sets: 3,
          reps: 8,
          weightKg: '20 kg mỗi bên (+ thanh đòn)',
          weightNotes: '20 kg mỗi bên',
          isWeightConfirmed: true,
          restSeconds: 90,
          targetRpe: 8,
          notes: 'Kéo tạ từ bục kê (block), siết mông lưng trên đỉnh.'
        },
        {
          exerciseId: 'EX_LEGS_04',
          exerciseName: 'Leg Press',
          muscleGroup: 'Legs',
          sets: 4,
          reps: 10,
          weightKg: '20 kg mỗi bên',
          weightNotes: '20 kg mỗi bên',
          isWeightConfirmed: true,
          restSeconds: 75,
          targetRpe: 8,
          notes: 'Đặt chân giữa bàn đạp, tăng áp lực vào đùi.'
        },
        {
          exerciseId: 'EX_LEGS_07',
          exerciseName: 'Hip Thrust',
          muscleGroup: 'Glutes',
          sets: 3,
          reps: 12,
          weightKg: '10 kg mỗi bên (+ thanh đòn)',
          weightNotes: '10 kg mỗi bên',
          isWeightConfirmed: true,
          restSeconds: 75,
          targetRpe: 8,
          notes: 'Kê lưng trên ghế, nâng hông siết chặt cơ mông 1 giây.'
        },
        {
          exerciseId: 'EX_LEGS_05',
          exerciseName: 'Leg Extension',
          muscleGroup: 'Legs',
          sets: 3,
          reps: 12,
          weightKg: 'Máy 55 kg',
          weightNotes: 'Máy hiển thị 55 kg',
          isWeightConfirmed: true,
          restSeconds: 60,
          targetRpe: 8,
          notes: 'Kiểm soát giai đoạn hạ tạ (eccentric).'
        }
      ],
      recoveryAdvice: 'Hồi phục cơ đùi sau và cơ mông. Tắm nước ấm và ngủ đủ 7-8 tiếng.'
    },

    // 4: THỨ SÁU — UPPER B
    {
      dayIndex: 4,
      dayOfWeek: 'Thứ Sáu',
      muscleGroup: 'Chest, Back, Shoulders, Arms',
      workoutType: 'Upper B',
      isRestDay: false,
      estimatedDurationMinutes: 70,
      calorieTarget: 1850,
      proteinTargetG: 135,
      exercises: [
        {
          exerciseId: 'EX_CHEST_02',
          exerciseName: 'Incline Dumbbell Bench Press',
          muscleGroup: 'Chest',
          sets: 3,
          reps: 10,
          weightKg: '12.5 kg mỗi tay',
          weightNotes: '12.5 kg mỗi tay',
          isWeightConfirmed: true,
          restSeconds: 75,
          targetRpe: 8,
          notes: 'Tập trung cơ ngực trên.'
        },
        {
          exerciseId: 'EX_CHEST_04',
          exerciseName: 'Chest Machine',
          muscleGroup: 'Chest',
          sets: 3,
          reps: 10,
          weightKg: 'Máy 55 kg',
          weightNotes: 'Máy hiển thị 55 kg',
          isWeightConfirmed: true,
          restSeconds: 60,
          targetRpe: 8,
          notes: 'Đẩy ngực trên máy, giữ lưng ép sát đệm.'
        },
        {
          exerciseId: 'EX_BACK_06',
          exerciseName: 'One-arm Hammer Row',
          muscleGroup: 'Back',
          sets: 3,
          reps: 10,
          weightKg: '10 kg mỗi tay',
          weightNotes: '10 kg mỗi tay',
          isWeightConfirmed: true,
          restSeconds: 60,
          targetRpe: 8,
          notes: 'Kéo khuỷu tay sát sườn, cảm nhận cơ xô.'
        },
        {
          exerciseId: 'EX_SHOULDER_03',
          exerciseName: 'Face Pull',
          muscleGroup: 'Shoulders',
          sets: 3,
          reps: 15,
          weightKg: 'Máy 25 kg',
          weightNotes: 'Máy hiển thị 25 kg',
          isWeightConfirmed: true,
          restSeconds: 60,
          targetRpe: 7,
          notes: 'Kéo dây về ngang trán, xoay ngoài khớp vai để bảo vệ khớp.'
        },
        {
          exerciseId: 'EX_BACK_07',
          exerciseName: 'Chin-up',
          muscleGroup: 'Back/Biceps',
          sets: 3,
          reps: 8, // Reps tối đa với form chuẩn
          weightKg: 'Bodyweight',
          weightNotes: 'Reps tối đa kỹ thuật tốt',
          isWeightConfirmed: true,
          restSeconds: 90,
          targetRpe: 9,
          notes: 'Lòng bàn tay hướng vào người, kéo ngực lên sát xà.'
        },
        {
          exerciseId: 'EX_SHOULDER_04',
          exerciseName: 'Overhead Press (Thanh đòn)',
          muscleGroup: 'Shoulders',
          sets: 3,
          reps: 10,
          weightKg: '20 kg (đòn không thêm tạ)',
          weightNotes: 'Thanh đòn không gắn thêm tạ',
          isWeightConfirmed: true,
          restSeconds: 75,
          targetRpe: 7,
          notes: 'Đẩy thẳng đứng qua đầu, siết mông bụng.'
        },
        {
          exerciseId: 'EX_ARMS_04',
          exerciseName: 'Dips (Xà kép)',
          muscleGroup: 'Arms/Chest',
          sets: 3,
          reps: 8, // Reps tối đa với form chuẩn
          weightKg: 'Bodyweight',
          weightNotes: 'Reps tối đa kỹ thuật tốt',
          isWeightConfirmed: true,
          restSeconds: 75,
          targetRpe: 9,
          notes: 'Hạ sâu có kiểm soát, đẩy người lên dứt khoát.'
        }
      ],
      recoveryAdvice: 'Buổi tập cường độ cao cho thân trên. Bổ sung đầy đủ carbohydrate và protein.'
    },

    // 5: THỨ BẢY — CARDIO
    {
      dayIndex: 5,
      dayOfWeek: 'Thứ Bảy',
      muscleGroup: 'Cardiovascular & Endurance',
      workoutType: 'Cardio',
      isRestDay: false,
      estimatedDurationMinutes: 40,
      calorieTarget: 1800,
      proteinTargetG: 125,
      exercises: [
        {
          exerciseId: 'EX_CARDIO_01',
          exerciseName: 'Cardio (Máy chạy dốc / Đạp xe)',
          muscleGroup: 'Cardio',
          sets: 1,
          reps: 35, // 35 phút
          weightKg: 'Nhịp tim Zone 2',
          weightNotes: 'Cấu hình theo tình trạng thực tế',
          isWeightConfirmed: true,
          restSeconds: 0,
          targetRpe: 6,
          notes: 'Duy trì nhịp tim đốt mỡ nhẹ nhàng, không gây quá tải cơ bắp.'
        }
      ],
      recoveryAdvice: 'Uống đủ nước bù điện giải sau buổi cardio.'
    },

    // 6: CHỦ NHẬT — NGHỈ MẶC ĐỊNH
    {
      dayIndex: 6,
      dayOfWeek: 'Chủ Nhật',
      muscleGroup: 'Rest & Full Recovery',
      workoutType: 'Nghỉ mặc định',
      isRestDay: true,
      estimatedDurationMinutes: 0,
      calorieTarget: 1700,
      proteinTargetG: 120,
      exercises: [],
      recoveryAdvice: 'Nghỉ ngơi hoàn toàn, tái tạo năng lượng cho tuần mới.'
    }
  ];

  /**
   * Lấy lịch PT nền cho 7 ngày của một tuần cụ thể (tính theo WeekStartDate)
   * @param {string} weekStartDateStr YYYY-MM-DD (Thứ Hai)
   */
  function generateBaseWeekSchedule(weekStartDateStr) {
    var parts = String(weekStartDateStr).split('-');
    var monday = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0);
    var schedule = [];

    for (var i = 0; i < 7; i++) {
      var d = new Date(monday);
      d.setDate(monday.getDate() + i);
      var dateFormatted = GymAI_Validation.formatLocalDate(d);

      var template = BASE_SCHEDULE[i];
      // Clone sâu để tránh mutate template gốc
      var daySchedule = {
        date: dateFormatted,
        dayOfWeek: template.dayOfWeek,
        muscleGroup: template.muscleGroup,
        workoutType: template.workoutType,
        isRestDay: template.isRestDay,
        estimatedDurationMinutes: template.estimatedDurationMinutes,
        calorieTarget: template.calorieTarget,
        proteinTargetG: template.proteinTargetG,
        exercises: JSON.parse(JSON.stringify(template.exercises)),
        recoveryAdvice: template.recoveryAdvice,
        isAdjusted: false
      };

      schedule.push(daySchedule);
    }

    return schedule;
  }

  /**
   * Lấy cấu hình lịch gốc của một thứ cụ thể
   */
  function getTemplateForDayIndex(dayIndex) {
    if (dayIndex >= 0 && dayIndex < 7) {
      return JSON.parse(JSON.stringify(BASE_SCHEDULE[dayIndex]));
    }
    return null;
  }

  return {
    BASE_SCHEDULE: BASE_SCHEDULE,
    generateBaseWeekSchedule: generateBaseWeekSchedule,
    getTemplateForDayIndex: getTemplateForDayIndex
  };
})();
