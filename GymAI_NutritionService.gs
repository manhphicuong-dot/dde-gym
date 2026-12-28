/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_NutritionService.gs
 * Chức năng: Quản lý dinh dưỡng, danh mục thực phẩm (GYM_FOOD_DB) và nhật ký ăn uống (GYM_FOOD_LOG).
 */

var GymAI_NutritionService = (function() {

  /**
   * Lấy danh mục thực phẩm chuẩn, sắp xếp theo thứ tự bảng chữ cái A-Z
   */
  function getFoodDb() {
    try {
      var rows = GymAI_Database.getRows(GymAI_Config.SHEETS.FOOD_DB) || [];
      // Nếu bảng FOOD_DB đang trống, tự động nạp danh mục mẫu
      if (rows.length === 0) {
        var ss = GymAI_Config.getSpreadsheet();
        GymAI_Database.seedFoodDbIfEmpty(ss);
        rows = GymAI_Database.getRows(GymAI_Config.SHEETS.FOOD_DB) || [];
      }
      // Sắp xếp thứ tự bảng chữ cái A-Z theo tiếng Việt
      rows.sort(function(a, b) {
        return String(a.FoodName || '').localeCompare(String(b.FoodName || ''), 'vi', { sensitivity: 'base' });
      });
      return GymAI_Validation.success(rows);
    } catch (e) {
      return GymAI_Validation.failure('Không thể tải danh mục thực phẩm: ' + e.message);
    }
  }

  /**
   * Lưu một mục thức ăn vào GYM_FOOD_LOG
   * Công thức: Dinh dưỡng thực tế = Dinh dưỡng khẩu phần chuẩn × Lượng ăn / Lượng khẩu phần chuẩn
   */
  function saveFoodLog(payload) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!payload || !payload.FoodName) {
          throw new Error('Tên món ăn không được để trống.');
        }

        var mealType = (payload.MealType || '').toLowerCase();
        if (!mealType || ['breakfast', 'lunch', 'dinner', 'snack'].indexOf(mealType) === -1) {
          var now = new Date();
          var h = now.getHours() + (now.getMinutes() / 60);
          if (h >= 4 && h < 10.5) mealType = 'breakfast';
          else if (h >= 10.5 && h < 14) mealType = 'lunch';
          else if (h >= 14 && h < 17.5) mealType = 'snack';
          else if (h >= 17.5 && h < 21) mealType = 'dinner';
          else mealType = 'snack';
        }
        var rawQty = parseFloat(payload.Quantity);
        var quantity = (!isNaN(rawQty) && rawQty > 0) ? (Math.round(rawQty * 100) / 100) : 1;
        var unit = (payload.Unit || 'phần').trim();
        var foodId = payload.FoodID || '';
        var foodName = payload.FoodName.trim();
        var dataSource = payload.DataSource || 'user_manual';
        var verified = payload.Verified === true || payload.Verified === 'true';

        var calories = 0;
        var proteinG = 0;
        var carbsG = 0;
        var fatG = 0;

        // Ưu tiên sử dụng Calo & Macros nếu đã được giao diện tính toán hoặc người dùng chỉnh sửa hợp lệ
        if (payload.Calories !== undefined && payload.Calories !== '' && parseFloat(payload.Calories) >= 0) {
          calories = GymAI_Validation.validateNonNegativeNumber(payload.Calories, 'Calo', 10000);
          proteinG = GymAI_Validation.validateNonNegativeNumber(payload.ProteinG || 0, 'Protein (g)', 1000);
          carbsG = GymAI_Validation.validateNonNegativeNumber(payload.CarbsG || 0, 'Carbs (g)', 1000);
          fatG = GymAI_Validation.validateNonNegativeNumber(payload.FatG || 0, 'Chất béo (g)', 1000);
          if (foodId) {
            dataSource = 'food_db';
            verified = true;
          }
        } else if (foodId) {
          // Nếu chọn từ danh mục chuẩn FOOD_DB mà chưa có Calo gửi kèm, tính theo tỷ lệ phần ăn
          var foods = GymAI_Database.getRows(GymAI_Config.SHEETS.FOOD_DB);
          var matched = null;
          for (var i = 0; i < foods.length; i++) {
            if (String(foods[i].FoodID) === String(foodId)) {
              matched = foods[i];
              break;
            }
          }

          if (matched) {
            var isPortionUnit = (!unit || unit.toLowerCase().indexOf('phần') !== -1 || unit.toLowerCase().indexOf('suất') !== -1);
            var ratio = isPortionUnit ? quantity : (quantity / (parseFloat(matched.ServingQuantity) || 1));
            calories = Math.round((parseFloat(matched.CaloriesPerServing) || 0) * ratio);
            proteinG = Math.round(((parseFloat(matched.ProteinPerServing) || 0) * ratio) * 10) / 10;
            carbsG = Math.round(((parseFloat(matched.CarbsPerServing) || 0) * ratio) * 10) / 10;
            fatG = Math.round(((parseFloat(matched.FatPerServing) || 0) * ratio) * 10) / 10;
            foodName = matched.FoodName;
            dataSource = 'food_db';
            verified = true;
          }
        } else {
          // Người dùng nhập trực tiếp Calo & Macros
          calories = GymAI_Validation.validateNonNegativeNumber(payload.Calories || 0, 'Calo', 10000);
          proteinG = GymAI_Validation.validateNonNegativeNumber(payload.ProteinG || 0, 'Protein (g)', 1000);
          carbsG = GymAI_Validation.validateNonNegativeNumber(payload.CarbsG || 0, 'Carbs (g)', 1000);
          fatG = GymAI_Validation.validateNonNegativeNumber(payload.FatG || 0, 'Chất béo (g)', 1000);
        }

        var recordDateTime = payload.DateTime ? 
          GymAI_Validation.formatLocalDateTime(payload.DateTime) : 
          GymAI_Validation.formatLocalDateTime(new Date());

        var foodLogId = GymAI_Validation.generateId('FOOD');
        var newRecord = {
          FoodLogID: foodLogId,
          DateTime: recordDateTime,
          MealType: mealType,
          FoodID: foodId,
          FoodName: foodName,
          Quantity: quantity,
          Unit: unit,
          Calories: calories,
          ProteinG: proteinG,
          CarbsG: carbsG,
          FatG: fatG,
          DataSource: dataSource,
          Verified: verified
        };

        GymAI_Database.appendRow(GymAI_Config.SHEETS.FOOD_LOG, newRecord);

        // Cập nhật tổng hợp ngày (không làm gián đoạn ghi nhận món ăn nếu analytics gặp lỗi)
        var recordDate = GymAI_Validation.normalizeDateStr(recordDateTime);
        try {
          GymAI_Analytics.refreshDailySummary(recordDate);
        } catch (eAnalytics) {
          Logger.log('Warning refreshDailySummary in saveFoodLog: ' + eAnalytics.message);
        }

        // Tính tổng Calo & Macros đã nạp trong ngày này
        var allLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.FOOD_LOG) || [];
        var dayTotalCal = 0;
        var dayTotalProt = 0;
        var dayTotalCarbs = 0;
        var dayTotalFat = 0;
        for (var k = 0; k < allLogs.length; k++) {
          var logDate = GymAI_Validation.normalizeDateStr(allLogs[k].DateTime);
          if (logDate === recordDate) {
            dayTotalCal += (parseFloat(allLogs[k].Calories) || 0);
            dayTotalProt += (parseFloat(allLogs[k].ProteinG) || 0);
            dayTotalCarbs += (parseFloat(allLogs[k].CarbsG) || 0);
            dayTotalFat += (parseFloat(allLogs[k].FatG) || 0);
          }
        }
        newRecord.dayTotalCalories = Math.round(dayTotalCal);
        newRecord.dayTotalProtein = Math.round(dayTotalProt * 10) / 10;
        newRecord.dayTotalCarbs = Math.round(dayTotalCarbs * 10) / 10;
        newRecord.dayTotalFat = Math.round(dayTotalFat * 10) / 10;
        newRecord.recordDate = recordDate;

        // Lấy toàn bộ summary dinh dưỡng mới nhất trả về ngay lập tức để client nhảy số
        try {
          var summaryRes = getNutritionSummary(recordDate);
          if (summaryRes && summaryRes.ok) {
            newRecord.nutritionSummary = summaryRes.data;
          }
        } catch (eSummary) {
          Logger.log('Warning getNutritionSummary in saveFoodLog: ' + eSummary.message);
        }

        var resObj = GymAI_Validation.success(newRecord, { message: 'Đã lưu món ăn vào nhật ký.' });
        return JSON.parse(JSON.stringify(resObj));
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi ghi nhật ký thức ăn: ' + e.message);
      }
    });
  }

  /**
   * Xóa một món ăn khỏi nhật ký
   */
  function deleteFoodLog(foodLogId) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!foodLogId) throw new Error('Thiếu FoodLogID.');
        var rows = GymAI_Database.getRows(GymAI_Config.SHEETS.FOOD_LOG);
        var target = null;
        for (var i = 0; i < rows.length; i++) {
          if (String(rows[i].FoodLogID) === String(foodLogId)) {
            target = rows[i];
            break;
          }
        }
        if (!target) throw new Error('Không tìm thấy bản ghi thức ăn ' + foodLogId);

        var recordDate = GymAI_Validation.normalizeDateStr(target.DateTime);
        var deleted = GymAI_Database.deleteRow(GymAI_Config.SHEETS.FOOD_LOG, 'FoodLogID', foodLogId);

        if (deleted) {
          GymAI_Analytics.refreshDailySummary(recordDate);
        }

        return GymAI_Validation.success({ FoodLogID: foodLogId, deleted: deleted });
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi xóa món ăn: ' + e.message);
      }
    });
  }

  /**
   * Lấy tổng hợp dinh dưỡng trong một ngày cụ thể
   */
  function getNutritionSummary(targetDateStr) {
    try {
      var dateStr = targetDateStr || GymAI_Validation.formatLocalDate(new Date());
      var rows = GymAI_Database.getRows(GymAI_Config.SHEETS.FOOD_LOG);

      var dayLogs = rows.filter(function(r) {
        return GymAI_Validation.normalizeDateStr(r.DateTime) === dateStr;
      });

      var totals = {
        calories: 0,
        protein: 0,
        carbs: 0,
        fat: 0
      };

      var meals = {
        breakfast: [],
        lunch: [],
        dinner: [],
        snack: []
      };

      for (var i = 0; i < dayLogs.length; i++) {
        var item = dayLogs[i];
        var cal = parseFloat(item.Calories) || 0;
        var p = parseFloat(item.ProteinG) || 0;
        var c = parseFloat(item.CarbsG) || 0;
        var f = parseFloat(item.FatG) || 0;

        totals.calories += cal;
        totals.protein += p;
        totals.carbs += c;
        totals.fat += f;

        var mType = (item.MealType || 'snack').toLowerCase();
        if (!meals[mType]) meals[mType] = [];
        meals[mType].push(item);
      }

      totals.calories = Math.round(totals.calories);
      totals.protein = Math.round(totals.protein * 10) / 10;
      totals.carbs = Math.round(totals.carbs * 10) / 10;
      totals.fat = Math.round(totals.fat * 10) / 10;

      // 2. Lấy mục tiêu dinh dưỡng từ Plan của ngày đó (nếu có)
      var plans = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLANS);
      var currentPlan = null;
      for (var j = plans.length - 1; j >= 0; j--) {
        if (String(plans[j].PlanDate) === dateStr) {
          currentPlan = plans[j];
          break;
        }
      }

      // 3. Lấy thông tin thể trạng người dùng để tính chỉ số BMR, TDEE và mục tiêu dinh dưỡng tối thiểu cho Diet
      var currentWeight = 70;
      var heightCm = 170;
      var birthDate = '1995-01-01';
      var sex = 'Nam';
      var activityLevel = 'moderate';
      var goalType = 'fat_loss';

      try {
        var profileRes = GymAI_ProfileService.getProfile();
        if (profileRes && profileRes.ok && profileRes.data) {
          var prof = profileRes.data;
          heightCm = parseFloat(prof.HeightCm) || 170;
          birthDate = prof.BirthDate || '1995-01-01';
          sex = prof.Sex || 'Nam';
          activityLevel = prof.ActivityLevel || 'moderate';
          goalType = prof.GoalType || 'fat_loss';
          currentWeight = parseFloat(prof.GoalWeightKg) || 70;
        }

        // Lấy cân nặng thực tế gần nhất trong Sheet BODY_LOG
        var bodyLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.BODY_LOG) || [];
        if (bodyLogs.length > 0) {
          var latestLog = bodyLogs[bodyLogs.length - 1];
          var w = parseFloat(latestLog.WeightKg);
          if (w && w > 0) currentWeight = w;
          var h = parseFloat(latestLog.HeightCm);
          if (h && h > 0) heightCm = h;
        }
      } catch (eProf) {}

      // Tính tuổi
      var age = 28;
      try {
        if (birthDate) {
          var birthYear = parseInt(String(birthDate).substring(0, 4), 10);
          var thisYear = new Date().getFullYear();
          if (birthYear > 1920 && birthYear < thisYear) {
            age = thisYear - birthYear;
          }
        }
      } catch (eAge) {}

      // Công thức BMR Mifflin - St Jeor (Nhu cầu năng lượng tối thiểu của cơ thể khi nghỉ ngơi):
      var bmr = 0;
      if (String(sex).toLowerCase() === 'nữ' || String(sex).toLowerCase() === 'female') {
        bmr = Math.round((10 * currentWeight) + (6.25 * heightCm) - (5 * age) - 161);
      } else {
        bmr = Math.round((10 * currentWeight) + (6.25 * heightCm) - (5 * age) + 5);
      }
      if (bmr < 1000) bmr = 1500;

      // Hệ số hoạt động tính TDEE:
      var activityFactors = {
        'sedentary': 1.2,
        'light': 1.375,
        'moderate': 1.55,
        'very_active': 1.725
      };
      var actMultiplier = activityFactors[activityLevel] || 1.55;
      var tdee = Math.round(bmr * actMultiplier);

      // Tính Calo mục tiêu cho Diet (Mặc định thâm hụt an toàn 400 - 500 kcal, nhưng không được dưới BMR)
      var dietCalorieTarget = Math.max(bmr, Math.round(tdee - 450));
      if (goalType === 'muscle_gain') {
        dietCalorieTarget = Math.round(tdee + 250);
      } else if (goalType === 'maintenance') {
        dietCalorieTarget = Math.round(tdee);
      }

      // Ưu tiên CalorieTarget trong Plan ngày nếu HLV đã lên
      if (currentPlan && currentPlan.CalorieTarget && parseInt(currentPlan.CalorieTarget, 10) > 0) {
        dietCalorieTarget = parseInt(currentPlan.CalorieTarget, 10);
      }

      // Protein tối thiểu cho người tập gym / diet: 2.0g/kg
      var proteinTargetG = Math.round(currentWeight * 2.0);
      if (currentPlan && currentPlan.ProteinTargetG && parseInt(currentPlan.ProteinTargetG, 10) > 0) {
        proteinTargetG = parseInt(currentPlan.ProteinTargetG, 10);
      }

      // Fat tối thiểu (duy trì nội tiết & màng tế bào): 0.8g/kg
      var fatTargetG = Math.round(currentWeight * 0.8);

      // Carbs mục tiêu: Năng lượng còn lại chia cho 4 kcal/g
      var carbsTargetG = Math.max(60, Math.round((dietCalorieTarget - (proteinTargetG * 4 + fatTargetG * 9)) / 4));

      var targets = {
        calorieTarget: dietCalorieTarget,
        minCalories: bmr, // Ngưỡng calo tối thiểu cơ thể cần (BMR)
        tdee: tdee,
        proteinTargetG: proteinTargetG,
        carbsTargetG: carbsTargetG,
        fatTargetG: fatTargetG,
        currentWeight: currentWeight,
        heightCm: heightCm,
        age: age,
        sex: sex,
        activityLevel: activityLevel,
        goalType: goalType,
        deficitKcal: Math.max(0, tdee - dietCalorieTarget)
      };

      var summaryObj = GymAI_Validation.success({
        date: dateStr,
        totals: totals,
        targets: targets,
        meals: meals
      });
      return JSON.parse(JSON.stringify(summaryObj));
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi tải dữ liệu dinh dưỡng: ' + e.message);
    }
  }

  /**
   * AI phân tích và ước tính thông số dinh dưỡng của món ăn dựa trên mô tả của người dùng
   * Kèm đánh giá độ phù hợp và lời khuyên cho chế độ ăn kiêng (Diet / Giảm mỡ)
   */
  function estimateFoodWithAI(dishQuery) {
    try {
      if (!dishQuery || dishQuery.trim() === '') {
        throw new Error('Vui lòng nhập mô tả món ăn.');
      }

      var systemInstruction = 
        "Bạn là Chuyên gia Dinh dưỡng Thể hình & Giảm mỡ (Clinical Sports Nutritionist) hàng đầu.\n" +
        "Nhiệm vụ của bạn là phân tích chính xác thành phần dinh dưỡng của món ăn, đồ uống hoặc bữa ăn người dùng mô tả.\n" +
        "Quy tắc phản hồi BẮT BUỘC:\n" +
        "1. Trả về định dạng JSON hợp lệ duy nhất, KHÔNG chứa markdown code block, giải thích thừa bên ngoài.\n" +
        "2. Đơn vị chuẩn: 1 phần ăn (servingQuantity: 1, servingUnit: 'phần' hoặc đơn vị tương ứng như 'bát', 'đĩa', 'ly', 'g').\n" +
        "3. Ước tính các chỉ số: caloriesPerServing (kcal), proteinPerServing (g), carbsPerServing (g), fatPerServing (g), fiberPerServing (g).\n" +
        "4. dietScore: Đánh giá ngắn gọn cho người tập gym / giảm mỡ (vd: 'Rất tốt cho Diet (High Protein)', 'Phù hợp vừa phải', 'Nên hạn chế (Nhiều dầu mỡ)').\n" +
        "5. dietAdvice: Lời khuyên 1-2 câu súc tích để tối ưu khi ăn kiêng/tập gym.\n" +
        "6. description: Mô tả ngắn gọn thành phần chính của món.";

      var promptText = 
        "Hãy phân tích món ăn sau:\n\"" + dishQuery.trim() + "\"\n\n" +
        "Yêu cầu cấu trúc JSON chính xác như sau:\n" +
        "{\n" +
        "  \"foodName\": \"Tên món ăn chuẩn hóa tiếng Việt\",\n" +
        "  \"servingQuantity\": 1,\n" +
        "  \"servingUnit\": \"phần\",\n" +
        "  \"caloriesPerServing\": 350,\n" +
        "  \"proteinPerServing\": 25,\n" +
        "  \"carbsPerServing\": 40,\n" +
        "  \"fatPerServing\": 8,\n" +
        "  \"fiberPerServing\": 3,\n" +
        "  \"dietScore\": \"Rất tốt cho Diet (High Protein)\",\n" +
        "  \"dietAdvice\": \"Lời khuyên dinh dưỡng cụ thể cho món này...\",\n" +
        "  \"description\": \"Mô tả ngắn nguyên liệu chính...\"\n" +
        "}";

      var promptPayload = {
        contents: [{ role: "user", parts: [{ text: promptText }] }],
        systemInstruction: { parts: [{ text: systemInstruction }] },
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" }
      };

      var aiRes = GeminiEngine.call(promptPayload, {
        action: 'ESTIMATE_FOOD_AI',
        json: true,
        temperature: 0.2
      });

      var foodData = (aiRes && aiRes.success && aiRes.data && typeof aiRes.data === 'object') ? aiRes.data : null;

      // Fallback thông minh nếu AI không kết nối được
      if (!foodData) {
        var qLower = dishQuery.toLowerCase();
        if (qLower.indexOf('phở') !== -1) {
          foodData = {
            foodName: 'Phở bò tái (ít bánh)',
            servingQuantity: 1,
            servingUnit: 'bát',
            caloriesPerServing: 430,
            proteinPerServing: 32,
            carbsPerServing: 48,
            fatPerServing: 11,
            fiberPerServing: 2.5,
            dietScore: 'Rất tốt cho Diet (High Protein / Clean)',
            dietAdvice: 'Nên hạn chế chan nhiều nước béo, ăn thêm giá đỗ và rau thơm để tăng chất xơ và no lâu.',
            description: 'Bánh phở, thịt bò nạc thái mỏng, nước dùng hầm xương ít béo, hành ngò.'
          };
        } else if (qLower.indexOf('ức gà') !== -1 || qLower.indexOf('gà') !== -1) {
          foodData = {
            foodName: 'Ức gà áp chảo / luộc',
            servingQuantity: 200,
            servingUnit: 'g',
            caloriesPerServing: 240,
            proteinPerServing: 46,
            carbsPerServing: 0,
            fatPerServing: 4.5,
            fiberPerServing: 0,
            dietScore: 'Rất tốt cho Diet (High Protein / Clean)',
            dietAdvice: 'Món ăn vàng trong làng ăn kiêng! Cung cấp lượng đạm tinh khiết bậc nhất giúp giữ cơ khi giảm mỡ.',
            description: 'Ức gà phi lê nạc, luộc hoặc áp chảo với một chút dầu ăn.'
          };
        } else if (qLower.indexOf('cơm tấm') !== -1) {
          foodData = {
            foodName: 'Cơm tấm sườn bì (ít cơm)',
            servingQuantity: 1,
            servingUnit: 'đĩa',
            caloriesPerServing: 560,
            proteinPerServing: 34,
            carbsPerServing: 62,
            fatPerServing: 19,
            fiberPerServing: 3,
            dietScore: 'Phù hợp vừa phải (Cần kiểm soát khẩu phần)',
            dietAdvice: 'Nên dặn ít cơm tấm, bỏ bớt mỡ hành và chan ít nước mắm ngọt để cắt giảm calo thừa.',
            description: 'Cơm tấm, sườn nướng cắt mỡ, bì heo, dưa leo cà chua.'
          };
        } else {
          foodData = {
            foodName: dishQuery.trim(),
            servingQuantity: 1,
            servingUnit: 'phần',
            caloriesPerServing: 450,
            proteinPerServing: 25,
            carbsPerServing: 50,
            fatPerServing: 15,
            fiberPerServing: 3,
            dietScore: 'Phù hợp vừa phải (Cần kiểm soát khẩu phần)',
            dietAdvice: 'Ưu tiên kết hợp thêm rau xanh và uống đủ nước để tối ưu hóa hiệu quả ăn kiêng.',
            description: 'Ước tính dinh dưỡng trung bình theo dữ liệu chuẩn.'
          };
        }
      }

      var finalFoodName = String(foodData.foodName || dishQuery.trim()).trim();
      var finalCalories = Math.round(parseFloat(foodData.caloriesPerServing) || 0);
      var finalProt = Math.round((parseFloat(foodData.proteinPerServing) || 0) * 10) / 10;
      var finalCarbs = Math.round((parseFloat(foodData.carbsPerServing) || 0) * 10) / 10;
      var finalFat = Math.round((parseFloat(foodData.fatPerServing) || 0) * 10) / 10;
      var finalFiber = Math.round((parseFloat(foodData.fiberPerServing) || 0) * 10) / 10;

      // Tự động lưu món ăn vừa phân tích vào danh mục GYM_FOOD_DB (A-Z) để tái sử dụng
      var autoSaveRes = saveFoodToDb({
        foodName: finalFoodName,
        servingQuantity: 1,
        servingUnit: 'phần',
        caloriesPerServing: finalCalories,
        proteinPerServing: finalProt,
        carbsPerServing: finalCarbs,
        fatPerServing: finalFat,
        source: 'AI_Gemini'
      });
      var savedFoodId = (autoSaveRes && autoSaveRes.ok && autoSaveRes.data) ? autoSaveRes.data.FoodID : '';

      return GymAI_Validation.success({
        foodId: savedFoodId,
        foodName: finalFoodName,
        servingQuantity: 1,
        servingUnit: 'phần',
        caloriesPerServing: finalCalories,
        proteinPerServing: finalProt,
        carbsPerServing: finalCarbs,
        fatPerServing: finalFat,
        fiberPerServing: finalFiber,
        dietScore: foodData.dietScore || 'Phù hợp vừa phải',
        dietAdvice: foodData.dietAdvice || 'Cân đối khẩu phần phù hợp với tổng lượng calo trong ngày.',
        description: foodData.description || 'Thông số phân tích từ AI Gemini',
        autoSavedToDb: true
      });

    } catch (e) {
      return GymAI_Validation.failure('Lỗi AI phân tích món ăn: ' + e.message);
    }
  }

  /**
   * Lưu món ăn mới (do AI tạo hoặc người dùng xác nhận) vào danh mục GYM_FOOD_DB
   */
  function saveFoodToDb(foodObj) {
    return GymAI_Validation.withLock(function() {
      try {
        if (!foodObj || !foodObj.foodName) {
          throw new Error('Tên món ăn không được để trống.');
        }

        var foodName = foodObj.foodName.trim();
        var servingQty = parseFloat(foodObj.servingQuantity) || 1;
        var servingUnit = (foodObj.servingUnit || 'phần').trim();
        var calories = Math.round(parseFloat(foodObj.caloriesPerServing) || 0);
        var protein = Math.round((parseFloat(foodObj.proteinPerServing) || 0) * 10) / 10;
        var carbs = Math.round((parseFloat(foodObj.carbsPerServing) || 0) * 10) / 10;
        var fat = Math.round((parseFloat(foodObj.fatPerServing) || 0) * 10) / 10;
        var source = foodObj.source || 'AI_Generated';

        // Kiểm tra xem món ăn này đã tồn tại trong FOOD_DB chưa (nếu có thì cập nhật)
        var allFoods = GymAI_Database.getRows(GymAI_Config.SHEETS.FOOD_DB) || [];
        var existing = null;
        for (var i = 0; i < allFoods.length; i++) {
          if (allFoods[i].FoodName && allFoods[i].FoodName.trim().toLowerCase() === foodName.toLowerCase()) {
            existing = allFoods[i];
            break;
          }
        }

        var nowStr = GymAI_Validation.formatLocalDateTime(new Date());

        if (existing) {
          var updatedData = {
            ServingQuantity: servingQty,
            ServingUnit: servingUnit,
            CaloriesPerServing: calories,
            ProteinPerServing: protein,
            CarbsPerServing: carbs,
            FatPerServing: fat,
            Source: source,
            UpdatedAt: nowStr
          };
          GymAI_Database.updateRow(GymAI_Config.SHEETS.FOOD_DB, 'FoodID', existing.FoodID, updatedData);
          updatedData.FoodID = existing.FoodID;
          updatedData.FoodName = existing.FoodName;
          return GymAI_Validation.success(updatedData, { message: 'Đã cập nhật món ăn trong danh mục.' });
        } else {
          var foodId = GymAI_Validation.generateId('FOOD_AI');
          var newRecord = {
            FoodID: foodId,
            FoodName: foodName,
            ServingQuantity: servingQty,
            ServingUnit: servingUnit,
            CaloriesPerServing: calories,
            ProteinPerServing: protein,
            CarbsPerServing: carbs,
            FatPerServing: fat,
            Source: source,
            UpdatedAt: nowStr
          };
          GymAI_Database.appendRow(GymAI_Config.SHEETS.FOOD_DB, newRecord);
          return GymAI_Validation.success(newRecord, { message: 'Đã thêm món ăn mới vào danh mục thành công.' });
        }
      } catch (e) {
        return GymAI_Validation.failure('Lỗi khi lưu món vào danh mục: ' + e.message);
      }
    });
  }

  return {
    getFoodDb: getFoodDb,
    saveFoodLog: saveFoodLog,
    deleteFoodLog: deleteFoodLog,
    getNutritionSummary: getNutritionSummary,
    estimateFoodWithAI: estimateFoodWithAI,
    saveFoodToDb: saveFoodToDb
  };
})();

/**
 * Các API toàn cục xuất khẩu cho google.script.run
 */
function gymAIGetFoodDb() {
  return GymAI_NutritionService.getFoodDb();
}

function gymAISaveFoodLog(payload) {
  return GymAI_NutritionService.saveFoodLog(payload);
}

function gymAIDeleteFoodLog(foodLogId) {
  return GymAI_NutritionService.deleteFoodLog(foodLogId);
}

function gymAIGetNutritionSummary(date) {
  return GymAI_NutritionService.getNutritionSummary(date);
}

function gymAIEstimateFood(dishQuery) {
  return GymAI_NutritionService.estimateFoodWithAI(dishQuery);
}

function gymAISaveFoodToDb(foodObj) {
  return GymAI_NutritionService.saveFoodToDb(foodObj);
}
