/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_Database.gs
 * Chức năng: Khởi tạo, quản lý và thao tác an toàn với 11 Google Sheets database.
 */

var GymAI_Database = (function() {

  /**
   * Khởi tạo hoặc cập nhật cấu trúc toàn bộ 11 Sheet của hệ thống
   */
  function setupDatabase() {
    return GymAI_Validation.withLock(function() {
      var ss = GymAI_Config.getSpreadsheet();
      var schemas = GymAI_Config.SCHEMAS;
      var createdOrUpdated = [];

      for (var sheetName in schemas) {
        if (!schemas.hasOwnProperty(sheetName)) continue;
        var headers = schemas[sheetName];
        var sheet = ss.getSheetByName(sheetName);

        if (!sheet) {
          sheet = ss.insertSheet(sheetName);
          sheet.appendRow(headers);
          // Định dạng tiêu đề
          var headerRange = sheet.getRange(1, 1, 1, headers.length);
          headerRange.setFontWeight('bold');
          headerRange.setBackground('#1E293B'); // Slate 800
          headerRange.setFontColor('#F8FAFC'); // Slate 50
          sheet.setFrozenRows(1);
          createdOrUpdated.push(sheetName + ' (Created)');
        } else {
          // Kiểm tra header hiện tại
          var lastCol = Math.max(sheet.getLastColumn(), 1);
          var existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
          var needsHeader = false;
          if (existingHeaders.length === 0 || existingHeaders[0] === '') {
            needsHeader = true;
          }
          if (needsHeader) {
            sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
            var hr = sheet.getRange(1, 1, 1, headers.length);
            hr.setFontWeight('bold');
            hr.setBackground('#1E293B');
            hr.setFontColor('#F8FAFC');
            sheet.setFrozenRows(1);
            createdOrUpdated.push(sheetName + ' (Header added)');
          } else {
            createdOrUpdated.push(sheetName + ' (Existing verified)');
          }
        }
      }

      // Xóa sheet mặc định "Sheet1" hoặc "Trang tính 1" nếu trống và đã có các sheet khác
      var defaultSheet = ss.getSheetByName('Sheet1') || ss.getSheetByName('Trang tính 1');
      if (defaultSheet && ss.getSheets().length > 1 && defaultSheet.getLastRow() === 0) {
        try { ss.deleteSheet(defaultSheet); } catch (e) {}
      }

      // Nạp dữ liệu hạt giống (Seed Data)
      seedExercisesIfEmpty(ss);
      seedFullExerciseLibrary(ss);
      seedFoodDbIfEmpty(ss);
      seedConfigIfEmpty(ss);

      return GymAI_Validation.success({
        message: 'Thiết lập cơ sở dữ liệu Gym AI thành công!',
        sheets: createdOrUpdated
      });
    });
  }

  /**
   * Đọc toàn bộ các dòng của sheet dưới dạng danh sách đối tượng JSON
   */
  function getRows(sheetName) {
    var ss = GymAI_Config.getSpreadsheet();
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      // Tự động khởi tạo 11 sheet nếu người dùng chưa chạy gymAIDbSetup lần đầu
      setupDatabase();
      sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        throw new Error('Không tìm thấy sheet: ' + sheetName + '. Vui lòng kiểm tra lại quyền truy cập Spreadsheet.');
      }
    }
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow <= 1 || lastCol === 0) {
      return [];
    }

    var data = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = data[0];
    var results = [];

    for (var i = 1; i < data.length; i++) {
      var row = data[i];
      var rowObj = { _rowIndex: i + 1 };
      var hasData = false;
      for (var j = 0; j < headers.length; j++) {
        var key = headers[j];
        if (key) {
          var val = row[j];
          if (val instanceof Date) {
            if (key === 'Date' || key === 'PlanDate' || key === 'BirthDate') {
              val = GymAI_Validation.formatLocalDate(val);
            } else {
              val = GymAI_Validation.formatLocalDateTime(val);
            }
          }
          rowObj[key] = val;
          if (val !== '' && val !== null && val !== undefined) {
            hasData = true;
          }
        }
      }
      if (hasData) {
        results.push(rowObj);
      }
    }
    return results;
  }

  /**
   * Thêm một dòng mới vào sheet dựa trên Schema chuẩn
   */
  function appendRow(sheetName, rowObj) {
    return GymAI_Validation.withLock(function() {
      var ss = GymAI_Config.getSpreadsheet();
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        setupDatabase();
        sheet = ss.getSheetByName(sheetName);
        if (!sheet) throw new Error('Không tìm thấy sheet: ' + sheetName);
      }
      var schema = GymAI_Config.SCHEMAS[sheetName];
      if (!schema) {
        throw new Error('Không tìm thấy schema cho sheet: ' + sheetName);
      }

      var rowValues = [];
      for (var i = 0; i < schema.length; i++) {
        var colName = schema[i];
        var val = rowObj[colName];
        rowValues.push(val !== undefined && val !== null ? val : '');
      }

      sheet.appendRow(rowValues);
      return rowObj;
    });
  }

  /**
   * Thêm nhiều dòng mới vào sheet cùng lúc (Batch Append) để tối ưu hiệu năng
   */
  function appendRows(sheetName, rowObjs) {
    if (!rowObjs || !Array.isArray(rowObjs) || rowObjs.length === 0) return [];
    return GymAI_Validation.withLock(function() {
      var ss = GymAI_Config.getSpreadsheet();
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) {
        setupDatabase();
        sheet = ss.getSheetByName(sheetName);
        if (!sheet) throw new Error('Không tìm thấy sheet: ' + sheetName);
      }
      var schema = GymAI_Config.SCHEMAS[sheetName];
      if (!schema) {
        throw new Error('Không tìm thấy schema cho sheet: ' + sheetName);
      }

      var matrix = [];
      for (var r = 0; r < rowObjs.length; r++) {
        var rowObj = rowObjs[r];
        var rowValues = [];
        for (var i = 0; i < schema.length; i++) {
          var colName = schema[i];
          var val = rowObj[colName];
          rowValues.push(val !== undefined && val !== null ? val : '');
        }
        matrix.push(rowValues);
      }

      var startRow = sheet.getLastRow() + 1;
      sheet.getRange(startRow, 1, matrix.length, schema.length).setValues(matrix);
      return rowObjs;
    });
  }

  /**
   * Cập nhật một dòng theo giá trị cột ID
   */
  function updateRow(sheetName, idColName, idVal, updateFields) {
    return GymAI_Validation.withLock(function() {
      var ss = GymAI_Config.getSpreadsheet();
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) throw new Error('Không tìm thấy sheet: ' + sheetName);

      var rows = getRows(sheetName);
      var targetRow = null;
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][idColName]) === String(idVal)) {
          targetRow = rows[i];
          break;
        }
      }

      if (!targetRow) {
        throw new Error('Không tìm thấy bản ghi với ' + idColName + ' = ' + idVal);
      }

      var schema = GymAI_Config.SCHEMAS[sheetName];
      var rowIndex = targetRow._rowIndex;
      var lastCol = schema.length;
      var currentValues = sheet.getRange(rowIndex, 1, 1, lastCol).getValues()[0];

      for (var j = 0; j < schema.length; j++) {
        var colName = schema[j];
        if (updateFields.hasOwnProperty(colName)) {
          currentValues[j] = updateFields[colName];
        }
      }

      sheet.getRange(rowIndex, 1, 1, lastCol).setValues([currentValues]);
      return targetRow;
    });
  }

  /**
   * Xóa một dòng theo giá trị cột ID
   */
  function deleteRow(sheetName, idColName, idVal) {
    return GymAI_Validation.withLock(function() {
      var ss = GymAI_Config.getSpreadsheet();
      var sheet = ss.getSheetByName(sheetName);
      if (!sheet) throw new Error('Không tìm thấy sheet: ' + sheetName);

      var rows = getRows(sheetName);
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][idColName]) === String(idVal)) {
          sheet.deleteRow(rows[i]._rowIndex);
          return true;
        }
      }
      return false;
    });
  }

  /**
   * Nạp danh mục bài tập chuẩn (Seed Exercises)
   */
  /**
   * Danh mục bài tập Gym tiêu chuẩn toàn diện phân loại theo nhóm cơ
   */
  var FULL_EXERCISE_CATALOG = [
    // --- 1. NGỰC (CHEST) ---
    ['EX_CHEST_01', 'Barbell Bench Press', 'Chest', 'compound', 'intermediate', 'Barbell, Bench', 'Nằm ghế phẳng, hạ tạ kiểm soát chạm nhẹ ngực giữa, đẩy dứt khoát không khóa khớp cùi chỏ.', 4, 8, 90, 'Khóa chặt cơ core, không nhấc mông khỏi ghế.', true],
    ['EX_CHEST_02', 'Incline Dumbbell Press', 'Chest', 'compound', 'intermediate', 'Dumbbells, Incline Bench', 'Ghế dốc 30-45 độ, siết cơ ngực trên khi đẩy tạ lên đỉnh, mở rộng lồng ngực khi hạ.', 3, 10, 75, 'Giữ cổ tay thẳng, không lắc tạ.', true],
    ['EX_CHEST_03', 'Push-up (Chống đẩy)', 'Chest', 'compound', 'beginner', 'Bodyweight', 'Giữ thân người thẳng như tấm ván, hạ người xuống ngực chạm gần sát sàn rồi đẩy lên.', 3, 15, 60, 'Không võng lưng dưới.', true],
    ['EX_CHEST_04', 'Chest Machine Press', 'Chest', 'compound', 'beginner', 'Chest Press Machine', 'Ngồi thẳng lưng, đẩy tay cầm máy về trước siết ngực, kiểm soát khi lùi tay.', 3, 10, 60, 'Cổ tay thẳng, không so vai.', true],
    ['EX_CHEST_05', 'Dumbbell Chest Flyes', 'Chest', 'isolation', 'intermediate', 'Dumbbells, Bench', 'Mở rộng tay sang hai bên cảm nhận căng cơ ngực, khép tay lại siết ép ngực ở đỉnh.', 3, 12, 60, 'Hơi chùng khuỷu tay để bảo vệ khớp.', true],
    ['EX_CHEST_06', 'Cable Crossover', 'Chest', 'isolation', 'intermediate', 'Cable Machine', 'Đứng chân trước chân sau, kéo hai dây cáp chụm lại phía trước ngực siết 1 giây.', 3, 15, 60, 'Cố định góc khuỷu tay, tập trung ép ngực.', true],
    ['EX_CHEST_07', 'Decline Dumbbell Press', 'Chest', 'compound', 'intermediate', 'Dumbbells, Decline Bench', 'Nằm ghế dốc xuống, đẩy tạ tập trung phát triển phần ngực dưới đầy đặn.', 3, 10, 75, 'Kiểm soát đường đi tạ khi hạ.', true],
    ['EX_CHEST_08', 'Dips for Chest', 'Chest', 'compound', 'advanced', 'Dip Station', 'Hơi chúi người về trước 30 độ, hạ xuống đến khi khuỷu vuông góc rồi đẩy lên.', 3, 8, 90, 'Không hạ quá sâu nếu vai kém linh hoạt.', true],

    // --- 2. LƯNG & XÔ (BACK) ---
    ['EX_BACK_01', 'Barbell Deadlift', 'Back', 'compound', 'advanced', 'Barbell', 'Bản lề hông (hip hinge), giữ cột sống trung tính, kéo tạ dọc cẳng chân, siết mông lưng ở đỉnh.', 4, 6, 120, 'Dừng ngay nếu cảm thấy nhói thắt lưng, luôn gồng core.', true],
    ['EX_BACK_02', 'Lat Pulldown', 'Back', 'isolation', 'beginner', 'Cable Machine', 'Kéo thanh đòn về phía xương quai xanh, ép chặt hai bả vai và siết cơ xô.', 4, 10, 75, 'Không ngả người ra sau quá nhiều lấy đà.', true],
    ['EX_BACK_03', 'Bent-over Dumbbell Row', 'Back', 'compound', 'intermediate', 'Dumbbells', 'Cúi gập hông 45 độ, kéo tạ về phía hông, ép sát cùi chỏ vào mạn sườn.', 3, 10, 75, 'Khóa chặt cơ bụng khi kéo, lưng luôn thẳng.', true],
    ['EX_BACK_04', 'Seated Cable Row', 'Back', 'compound', 'intermediate', 'Cable Row Machine', 'Ngồi thẳng lưng, kéo tay cầm về phía rốn, ép chặt hai bả vai vào nhau.', 3, 12, 60, 'Không đung đưa thân người lấy trớn.', true],
    ['EX_BACK_05', 'Block Pull', 'Back', 'compound', 'advanced', 'Barbell, Blocks', 'Kéo tạ đòn từ bục kê cao ngang gối, tập trung tối đa sức mạnh lưng trên và mông đùi.', 3, 8, 90, 'Giữ cột sống trung tính suốt bài tập.', true],
    ['EX_BACK_06', 'One-arm Dumbbell Row', 'Back', 'compound', 'intermediate', 'Dumbbells, Bench', 'Chống một gối và tay lên ghế, tay kia kéo tạ sát sườn siết cơ xô.', 3, 10, 60, 'Lưng thẳng song song mặt đất.', true],
    ['EX_BACK_07', 'Chin-up', 'Back', 'compound', 'intermediate', 'Pull-up Bar', 'Lòng bàn tay hướng vào trong, kéo người lên đến khi cằm vượt qua xà đơn.', 3, 8, 90, 'Siết cơ bụng chống đung đưa thân người.', true],
    ['EX_BACK_08', 'Wide-grip Pull-up', 'Back', 'compound', 'advanced', 'Pull-up Bar', 'Nắm rộng tay, kéo ngực lên phía xà mở rộng bề ngang lưng xô hình chữ V.', 3, 6, 90, 'Hạ người hoàn toàn kiểm soát chuyển động.', true],
    ['EX_BACK_09', 'T-Bar Row', 'Back', 'compound', 'intermediate', 'T-Bar Row Machine / Barbell', 'Cúi người kéo thanh đòn chữ T về sát bụng, kích hoạt toàn diện độ dày cơ lưng.', 3, 10, 75, 'Gồng chặt cơ mông và đùi sau để trụ vững.', true],
    ['EX_BACK_10', 'Hyperextension', 'Back', 'isolation', 'beginner', 'Hyperextension Bench', 'Gập hông 90 độ rồi nâng người lên thẳng trục cột sống, rèn cơ dựng sống thắt lưng.', 3, 15, 60, 'Không ưỡn ngửa lưng ra sau quá mức.', true],

    // --- 3. CHÂN & ĐÙI (LEGS) ---
    ['EX_LEGS_01', 'Barbell Back Squat', 'Legs', 'compound', 'intermediate', 'Barbell, Squat Rack', 'Gánh tạ sau vai, hạ hông xuống ngang hoặc dưới song song, gối mở theo mũi chân.', 4, 8, 120, 'Gót chân luôn bám chặt sàn, gồng chặt core.', true],
    ['EX_LEGS_02', 'Dumbbell Romanian Deadlift (RDL)', 'Legs', 'compound', 'intermediate', 'Dumbbells', 'Đẩy hông ra sau, cảm nhận căng cơ đùi sau tối đa, giữ thanh tạ sát chân.', 3, 10, 90, 'Không gù lưng dưới, gối hơi chùng nhẹ.', true],
    ['EX_LEGS_03', 'Walking Lunges', 'Legs', 'compound', 'beginner', 'Dumbbells / Bodyweight', 'Bước dài chân về trước, hạ trọng tâm góc 90 độ hai đầu gối luân phiên.', 3, 12, 60, 'Giữ thăng bằng và giữ thân trên thẳng đứng.', true],
    ['EX_LEGS_04', 'Leg Press', 'Legs', 'compound', 'intermediate', 'Leg Press Machine', 'Hạ bàn đạp sâu 90 độ, đẩy tạ bằng gót chân, không khóa cứng khớp gối.', 3, 12, 75, 'Giữ mông và lưng dưới ép sát ghế đệm.', true],
    ['EX_LEGS_05', 'Leg Extension', 'Legs', 'isolation', 'beginner', 'Leg Extension Machine', 'Đá đùi trước lên điểm cao nhất siết 1 giây, hạ xuống chậm rãi kiểm soát.', 3, 12, 60, 'Điều chỉnh đệm vừa vặn khớp cổ chân.', true],
    ['EX_LEGS_06', 'Lying Leg Curl', 'Legs', 'isolation', 'beginner', 'Leg Curl Machine', 'Nằm sấp móc tạ ép đùi sau vào mông, kiểm soát đường về.', 3, 12, 60, 'Không nhấc xương chậu khỏi đệm nằm.', true],
    ['EX_LEGS_07', 'Hip Thrust', 'Glutes', 'compound', 'intermediate', 'Barbell, Bench', 'Tựa lưng vào ghế, đặt đòn ngang hông, đẩy hông lên siết chặt cơ mông ở đỉnh 1-2 giây.', 3, 12, 75, 'Cằm gập nhẹ nhìn thẳng về trước.', true],
    ['EX_LEGS_08', 'Bulgarian Split Squat', 'Legs', 'compound', 'intermediate', 'Dumbbells, Bench', 'Kê một mu bàn chân lên ghế sau, hạ gối chân trước góc 90 độ rèn đùi và mông.', 3, 10, 75, 'Đầu gối chân trước hướng theo mũi chân.', true],
    ['EX_LEGS_09', 'Standing Calf Raise', 'Legs', 'isolation', 'beginner', 'Calf Machine / Dumbbells', 'Đứng nhón gót chân lên điểm cao nhất siết bắp chuối 1 giây rồi hạ sâu.', 4, 15, 45, 'Không nhún gối lấy trớn.', true],
    ['EX_LEGS_10', 'Goblet Squat', 'Legs', 'compound', 'beginner', 'Kettlebell / Dumbbell', 'Ôm một quả tạ trước ngực, ngồi xổm sâu mở rộng hông, rất tốt cho người mới.', 3, 12, 60, 'Giữ ngực mở rộng, khuỷu tay lọt giữa hai đùi.', true],
    ['EX_LEGS_11', 'Barbell Front Squat', 'Legs', 'compound', 'advanced', 'Barbell, Rack', 'Đặt tạ đòn trước vai, giữ lưng thẳng đứng tuyệt đối, tác động cực mạnh đùi trước.', 3, 8, 90, 'Khuỷu tay luôn nâng cao song song mặt sàn.', true],

    // --- 4. VAI (SHOULDERS) ---
    ['EX_SHOULDER_01', 'Overhead Dumbbell Press', 'Shoulders', 'compound', 'intermediate', 'Dumbbells', 'Ngồi tựa ghế 80 độ, đẩy tạ lên đỉnh qua đầu siết cơ vai, hạ ngang tai.', 3, 10, 75, 'Không ưỡn ngực võng lưng quá mức.', true],
    ['EX_SHOULDER_02', 'Lateral Raises (Dang tạ vai giữa)', 'Shoulders', 'isolation', 'beginner', 'Dumbbells', 'Nâng tạ sang hai bên đến khi cánh tay song song mặt đất, hơi xoay ngón út lên.', 4, 12, 60, 'Không nhún người vung tạ lấy đà.', true],
    ['EX_SHOULDER_03', 'Face Pull', 'Shoulders', 'isolation', 'beginner', 'Cable Machine', 'Kéo dây thừng về ngang trán, mở rộng khuỷu tay và xoay ngoài khớp vai.', 3, 15, 60, 'Cực tốt để chỉnh gù lưng và khỏe vai sau.', true],
    ['EX_SHOULDER_04', 'Overhead Press (Barbell OHP)', 'Shoulders', 'compound', 'intermediate', 'Barbell', 'Đứng thẳng đẩy thanh đòn qua đầu, khóa chặt cơ mông và cơ bụng suốt buổi.', 3, 8, 90, 'Không ngả người ra sau khi tạ vượt đỉnh đầu.', true],
    ['EX_SHOULDER_05', 'Reverse Pec Deck (Vai sau máy)', 'Shoulders', 'isolation', 'beginner', 'Pec Deck Machine', 'Ngồi quay mặt vào máy, dang hai cánh tay ra sau ép chặt cơ vai sau.', 3, 15, 60, 'Giữ khuỷu tay ngang tầm vai.', true],
    ['EX_SHOULDER_06', 'Front Dumbbell Raise', 'Shoulders', 'isolation', 'beginner', 'Dumbbells', 'Nâng tạ tay về phía trước ngang tầm mắt, tác động cơ vai trước.', 3, 12, 60, 'Kiểm soát nhịp hạ tạ từ từ.', true],
    ['EX_SHOULDER_07', 'Arnold Press', 'Shoulders', 'compound', 'intermediate', 'Dumbbells', 'Bắt đầu lòng bàn tay quay vào ngực, xoay ngoài khi đẩy tạ lên đỉnh kiểu Arnold.', 3, 10, 75, 'Chuyển động mượt mà liên tục.', true],
    ['EX_SHOULDER_08', 'Barbell Shrugs (Nhún cầu vai)', 'Shoulders', 'isolation', 'beginner', 'Barbell / Dumbbells', 'Cầm tạ nhún hai bả vai lên cao chạm mang tai siết 1 giây rồi hạ.', 3, 15, 60, 'Chỉ nhún thẳng lên xuống, không xoay khớp vai.', true],

    // --- 5. TAY (ARMS: BICEPS & TRICEPS) ---
    ['EX_ARMS_01', 'Barbell Bicep Curl', 'Arms', 'isolation', 'beginner', 'Barbell', 'Đứng thẳng cuốn tạ đòn, giữ cố định khuỷu tay sát hai bên sườn.', 3, 12, 60, 'Không đung đưa lưng để lấy trớn.', true],
    ['EX_ARMS_02', 'Tricep Rope Pushdown', 'Arms', 'isolation', 'beginner', 'Cable Machine', 'Kéo dây thừng xuống và tách rộng hai bên hông ở đáy chuyển động.', 3, 12, 60, 'Khóa chặt cùi chỏ cố định bên thân người.', true],
    ['EX_ARMS_03', 'Dumbbell Biceps Curl', 'Arms', 'isolation', 'beginner', 'Dumbbells', 'Cuốn tạ tay đơn luân phiên hoặc cùng lúc, xoay cổ tay ngửa ra ngoài ở đỉnh.', 3, 12, 60, 'Cố định vai, tập trung cơ nhị đầu.', true],
    ['EX_ARMS_04', 'Dips for Triceps', 'Arms', 'compound', 'intermediate', 'Dip Station / Bench', 'Thân người thẳng đứng, gập khuỷu tay 90 độ rồi đẩy dứt khoát tác động tay sau.', 3, 10, 75, 'Giữ cùi chỏ ép sát thân người.', true],
    ['EX_ARMS_05', 'Dumbbell Hammer Curl', 'Arms', 'isolation', 'beginner', 'Dumbbells', 'Cầm tạ đơn lòng bàn tay hướng vào nhau, cuốn tạ rèn độ dày tay trước và cẳng tay.', 3, 12, 60, 'Cực tốt cho cơ brachialis.', true],
    ['EX_ARMS_06', 'Skull Crusher (Lying Triceps Ext)', 'Arms', 'isolation', 'intermediate', 'EZ Bar / Dumbbells', 'Nằm ghế phẳng hạ tạ về sát trán, đẩy tạ lên bằng cơ tam đầu tay sau.', 3, 10, 75, 'Cố định vị trí bắp tay trên.', true],
    ['EX_ARMS_07', 'Incline Dumbbell Curl', 'Arms', 'isolation', 'intermediate', 'Dumbbells, Incline Bench', 'Nằm ghế dốc 45 độ thả lỏng tay, cuốn tạ cảm nhận kéo căng đỉnh bắp tay trước.', 3, 12, 60, 'Không nhấc khuỷu tay về trước.', true],
    ['EX_ARMS_08', 'Overhead Triceps Extension', 'Arms', 'isolation', 'beginner', 'Dumbbell / Cable', 'Đưa tạ đơn qua sau đầu, duỗi thẳng khuỷu tay lên trần nhà siết tay sau.', 3, 12, 60, 'Khóa chặt vị trí cùi chỏ không loe sang hai bên.', true],

    // --- 6. BỤNG & CORE (CORE / ABS) ---
    ['EX_CORE_01', 'Plank', 'Core', 'isometric', 'beginner', 'Bodyweight', 'Chống cẳng tay và mũi chân, siết chặt mông và cơ bụng suốt thời gian giữ.', 3, 45, 45, 'Không chùng hông hoặc nhổm mông.', true],
    ['EX_CORE_02', 'Crunches (Gập bụng chuẩn)', 'Core', 'isolation', 'beginner', 'Bodyweight / Mat', 'Cuộn cơ bụng nâng vai lên khỏi sàn, thở hết hơi ra siết chặt cơ bụng.', 4, 20, 45, 'Không dùng tay kéo cổ.', true],
    ['EX_CORE_03', 'Hanging Leg Raise', 'Core', 'isolation', 'intermediate', 'Pull-up Bar', 'Treo người trên xà, cuộn xương chậu nâng đùi hoặc gối lên cao siết bụng dưới.', 3, 12, 60, 'Không vung lắc thân người lấy đà.', true],
    ['EX_CORE_04', 'Russian Twist', 'Core', 'isolation', 'beginner', 'Bodyweight / Plate', 'Ngồi nhấc chân khỏi sàn, xoay thân trên luân phiên hai bên siết cơ liên sườn.', 3, 20, 45, 'Giữ thắt lưng thẳng, xoay từ lồng ngực.', true],
    ['EX_CORE_05', 'Cable Woodchoppers', 'Core', 'isolation', 'intermediate', 'Cable Machine', 'Đứng xoay kéo cáp chéo từ trên xuống dưới hoặc ngược lại, rèn cơ bụng xoay.', 3, 15, 45, 'Xoay từ hông và eo, giữ tay thẳng.', true],
    ['EX_CORE_06', 'Ab Wheel Rollout', 'Core', 'compound', 'advanced', 'Ab Wheel', 'Quỳ gối lăn bánh xe về trước kéo giãn tối đa, cuộn cơ bụng kéo về vị trí ban đầu.', 3, 10, 60, 'Luôn giữ lưng hơi gù nhẹ chống võng thắt lưng.', true],

    // --- 7. TIM MẠCH & ĐỐT MỠ (CARDIO & HIIT) ---
    ['EX_CARDIO_01', 'Incline Treadmill Walking', 'Cardio', 'cardio', 'beginner', 'Treadmill', 'Đi bộ trên máy chạy dốc 8-12%, tốc độ 4.5-5.5 km/h trong 30-45 phút.', 1, 35, 0, 'Duy trì nhịp tim vùng Zone 2 đốt mỡ bền vững.', true],
    ['EX_CARDIO_02', 'Stationary Cycling / HIIT', 'Cardio', 'cardio', 'beginner', 'Stationary Bike', 'Đạp xe biến tốc 30 giây hết tốc lực xen kẽ 60 giây thả lỏng.', 1, 20, 0, 'Tăng cường sức bền tim mạch và trao đổi chất.', true],
    ['EX_CARDIO_03', 'Rowing Machine (Chèo thuyền)', 'Cardio', 'cardio', 'intermediate', 'Rowing Machine', 'Đạp chân ngả người kéo tay nhịp nhàng trên máy chèo thuyền đốt calo toàn thân.', 1, 25, 0, 'Lưng thẳng, dùng lực từ đùi đẩy trước.', true],
    ['EX_CARDIO_04', 'Jump Rope (Nhảy dây)', 'Cardio', 'cardio', 'intermediate', 'Jump Rope', 'Nhảy dây tốc độ đều 1-2 phút mỗi hiệp, lặp lại 5-8 hiệp.', 5, 2, 45, 'Tiếp đất bằng ức bàn chân êm ái.', true],
    ['EX_CARDIO_05', 'Stair Climber (Leo thang)', 'Cardio', 'cardio', 'intermediate', 'Stair Climber Machine', 'Leo bậc thang liên tục 20-30 phút nhịp nhàng, kích hoạt đùi và mông săn chắc.', 1, 25, 0, 'Không tựa dồn hết trọng lượng lên tay vịn.', true],

    // --- 8. NGHỈ NGƠI & PHỤC HỒI (REST & RECOVERY) ---
    ['EX_REST_01', 'Full Rest & Sleep Recovery', 'Rest', 'recovery', 'beginner', 'None', 'Nghỉ ngơi hoàn toàn, ngủ đủ 7-8 tiếng, uống đủ nước và bổ sung vi chất.', 1, 1, 0, 'Để cơ bắp tái tạo glycogen và phục hồi hệ thần kinh.', true],
    ['EX_REST_02', 'Foam Rolling & Joint Mobility', 'Rest', 'mobility', 'beginner', 'Foam Roller, Mat', 'Lăn bọt giãn cơ các nhóm cơ bị căng mỏi (đùi, lưng, bắp chuối) 15-20 phút.', 1, 20, 0, 'Thở đều khi lăn qua điểm căng mỏi (trigger points).', true],
    ['EX_REST_03', 'Active Recovery Walk', 'Rest', 'recovery', 'beginner', 'Outdoor / Treadmill', 'Đi bộ nhẹ nhàng ngoài trời hoặc công viên hít thở không khí trong lành.', 1, 30, 0, 'Giúp tăng lưu thông máu đào thải axit lactic tích tụ.', true]
  ];

  /**
   * Nạp danh mục bài tập chuẩn đầy đủ (Seed Exercises) nếu bảng trống
   */
  function seedExercisesIfEmpty(ss) {
    var sheet = ss.getSheetByName(GymAI_Config.SHEETS.EXERCISES);
    if (!sheet || sheet.getLastRow() > 1) return;

    for (var k = 0; k < FULL_EXERCISE_CATALOG.length; k++) {
      sheet.appendRow(FULL_EXERCISE_CATALOG[k]);
    }
  }

  /**
   * Bổ sung các bài tập chuẩn còn thiếu vào bảng GYM_EXERCISES mà không làm mất bài cũ
   */
  function seedFullExerciseLibrary(ss, forceReset) {
    var sheet = ss.getSheetByName(GymAI_Config.SHEETS.EXERCISES);
    if (!sheet) return { addedCount: 0, totalCount: 0 };

    var rows = getRows(GymAI_Config.SHEETS.EXERCISES);
    var existingIds = {};
    for (var r = 0; r < rows.length; r++) {
      existingIds[String(rows[r].ExerciseID)] = true;
    }

    var added = 0;
    for (var i = 0; i < FULL_EXERCISE_CATALOG.length; i++) {
      var item = FULL_EXERCISE_CATALOG[i];
      if (!existingIds[item[0]]) {
        sheet.appendRow(item);
        existingIds[item[0]] = true;
        added++;
      }
    }

    return {
      addedCount: added,
      totalCount: sheet.getLastRow() - 1
    };
  }

  /**
   * Tạo mới hoặc chuẩn hóa Sheet BAITAP theo yêu cầu
   */
  function initBaiTapSheet(clearExisting) {
    return GymAI_Validation.withLock(function() {
      var ss = GymAI_Config.getSpreadsheet();
      var sheetName = GymAI_Config.SHEETS.BAITAP || 'BAITAP';
      var sheet = ss.getSheetByName(sheetName);
      var headers = GymAI_Config.SCHEMAS[GymAI_Config.SHEETS.BAITAP];

      if (!sheet) {
        sheet = ss.insertSheet(sheetName);
        sheet.appendRow(headers);
      } else {
        if (clearExisting && sheet.getLastRow() > 1) {
          sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).clearContent();
        }
        var firstRow = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), headers.length)).getValues()[0];
        if (!firstRow[0] || firstRow[0] === '') {
          sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        }
      }

      // Định dạng chuyên nghiệp cho Sheet BAITAP: Dark Slate + Cyan
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setFontWeight('bold');
      headerRange.setBackground('#0F172A');
      headerRange.setFontColor('#38BDF8');
      headerRange.setFontSize(10);
      sheet.setFrozenRows(1);

      return sheet;
    });
  }

  /**
   * Lưu danh sách bài tập vào Sheet BAITAP (Batch Append) và đồng bộ GYM_EXERCISES
   */
  function saveBaiTapBatch(exercisesList, sourceTag) {
    return GymAI_Validation.withLock(function() {
      var ss = GymAI_Config.getSpreadsheet();
      var sheet = initBaiTapSheet(false);
      var nowStr = GymAI_Validation.formatLocalDateTime(new Date());
      var src = sourceTag || 'AI_Gemini';

      var rowsToAppend = [];
      var gymExercisesToAppend = [];
      var existingRows = getRows(GymAI_Config.SHEETS.BAITAP || 'BAITAP');
      var existingNames = {};
      existingRows.forEach(function(r) {
        var nameKey = String(r.ExerciseName || r.Name || r['Tên bài tập'] || '').toLowerCase().trim();
        if (nameKey) existingNames[nameKey] = true;
      });

      var addedCount = 0;
      for (var i = 0; i < exercisesList.length; i++) {
        var ex = exercisesList[i];
        var exName = (ex.exerciseName || ex.name || ex.ExerciseName || '').trim();
        if (!exName) continue;

        var nameLower = exName.toLowerCase();
        if (existingNames[nameLower]) {
          continue; // Bỏ qua trùng lặp
        }

        var exId = ex.exerciseId || ex.ExerciseID || ('BT_' + Utilities.getUuid().substring(0, 8).toUpperCase());
        var muscle = ex.muscleGroup || ex.MuscleGroup || 'Toàn thân';
        var equip = ex.equipment || ex.Equipment || 'Dụng cụ tập';
        var sets = parseInt(ex.defaultSets || ex.DefaultSets || 3, 10);
        var reps = parseInt(ex.defaultReps || ex.DefaultReps || 10, 10);
        var rest = parseInt(ex.restSeconds || ex.RestSeconds || 60, 10);
        var inst = ex.instructions || ex.Instructions || '';
        var diff = ex.difficulty || ex.Difficulty || 'Trung cấp';

        rowsToAppend.push([
          exId,
          exName,
          muscle,
          equip,
          sets,
          reps,
          rest,
          inst,
          diff,
          src,
          nowStr
        ]);

        gymExercisesToAppend.push([
          exId,
          exName,
          muscle,
          'compound',
          diff.toLowerCase() === 'cơ bản' ? 'beginner' : (diff.toLowerCase() === 'nâng cao' ? 'advanced' : 'intermediate'),
          equip,
          inst,
          sets,
          reps,
          rest,
          'Thực hiện chuẩn form và kiểm soát chuyển động',
          true
        ]);

        existingNames[nameLower] = true;
        addedCount++;
      }

      if (rowsToAppend.length > 0) {
        var startRow = sheet.getLastRow() + 1;
        var numRows = rowsToAppend.length;
        var numCols = rowsToAppend[0].length;
        sheet.getRange(startRow, 1, numRows, numCols).setValues(rowsToAppend);

        // Đồng bộ sang GYM_EXERCISES
        var gymExSheet = ss.getSheetByName(GymAI_Config.SHEETS.EXERCISES);
        if (gymExSheet) {
          var gymStartRow = gymExSheet.getLastRow() + 1;
          gymExSheet.getRange(gymStartRow, 1, gymExercisesToAppend.length, gymExercisesToAppend[0].length).setValues(gymExercisesToAppend);
        }
      }

      return {
        addedCount: addedCount,
        totalInSheet: sheet.getLastRow() - 1
      };
    });
  }

  /**
   * API nạp / cập nhật đầy đủ thư viện bài tập vào Sheet GYM_EXERCISES
   */
  function populateExerciseLibrary(forceReset) {
    return GymAI_Validation.withLock(function() {
      var ss = GymAI_Config.getSpreadsheet();
      var res = seedFullExerciseLibrary(ss, forceReset);
      return GymAI_Validation.success(res, {
        message: 'Đã cập nhật thư viện bài tập: Thêm mới ' + res.addedCount + ' bài, tổng cộng ' + res.totalCount + ' bài tập trong Sheet!'
      });
    });
  }

  /**
   * Nạp danh mục thực phẩm chuẩn (Seed Food DB)
   */
  function seedFoodDbIfEmpty(ss) {
    var sheet = ss.getSheetByName(GymAI_Config.SHEETS.FOOD_DB);
    if (!sheet || sheet.getLastRow() > 1) return;

    var now = GymAI_Validation.formatLocalDateTime(new Date());
    var defaultFoods = [
      ['FOOD_001', 'Ức gà luộc / hấp (không da)', 100, 'g', 165, 31.0, 0.0, 3.6, 'Standard USDA', now],
      ['FOOD_002', 'Trứng gà ta (nguyên quả)', 1, 'quả (50g)', 72, 6.3, 0.4, 4.8, 'Standard USDA', now],
      ['FOOD_003', 'Lòng trắng trứng gà', 1, 'quả', 17, 3.6, 0.2, 0.1, 'Standard USDA', now],
      ['FOOD_004', 'Thịt thăn bò áp chảo / xào', 100, 'g', 217, 26.1, 0.0, 11.8, 'Standard USDA', now],
      ['FOOD_005', 'Cá hồi fillet nướng/áp chảo', 100, 'g', 206, 22.1, 0.0, 12.3, 'Standard USDA', now],
      ['FOOD_006', 'Cơm trắng (gạo tẻ)', 100, 'g (1 chén vừa)', 130, 2.7, 28.2, 0.3, 'Viện Dinh Dưỡng VN', now],
      ['FOOD_007', 'Khoai lang luộc / hấp', 100, 'g', 86, 1.6, 20.1, 0.1, 'Viện Dinh Dưỡng VN', now],
      ['FOOD_008', 'Yến mạch cán dẹt (Rolled Oats)', 40, 'g', 152, 5.3, 27.0, 2.6, 'Standard USDA', now],
      ['FOOD_009', 'Whey Protein Isolate', 1, 'muỗng (30g)', 120, 25.0, 1.5, 1.0, 'Supplement Label', now],
      ['FOOD_010', 'Sữa chua Hy Lạp không đường (Greek Yogurt)', 100, 'g', 59, 10.0, 3.6, 0.4, 'Standard USDA', now],
      ['FOOD_011', 'Chuối tiêu chín', 1, 'trái vừa (100g)', 89, 1.1, 22.8, 0.3, 'Viện Dinh Dưỡng VN', now],
      ['FOOD_012', 'Bông cải xanh luộc (Broccoli)', 100, 'g', 34, 2.8, 6.6, 0.4, 'Standard USDA', now],
      ['FOOD_013', 'Hạt hạnh nhân (Almonds)', 30, 'g (khoảng 23 hạt)', 170, 6.0, 6.0, 15.0, 'Standard USDA', now],
      ['FOOD_014', 'Dầu ô liu (Olive oil)', 1, 'thìa canh (14g)', 119, 0.0, 0.0, 13.5, 'Standard USDA', now],
      ['FOOD_015', 'Phở bò chín (tô vừa)', 1, 'tô (500g)', 450, 25.0, 65.0, 10.0, 'Ước lượng chuẩn VN', now]
    ];

    for (var m = 0; m < defaultFoods.length; m++) {
      sheet.appendRow(defaultFoods[m]);
    }
  }

  /**
   * Nạp cấu hình mặc định (Seed Config)
   */
  function seedConfigIfEmpty(ss) {
    var sheet = ss.getSheetByName(GymAI_Config.SHEETS.CONFIG);
    if (!sheet || sheet.getLastRow() > 1) return;

    var now = GymAI_Validation.formatLocalDateTime(new Date());
    var defaultConfigs = [
      ['TIMEZONE', GymAI_Config.TIMEZONE, now],
      ['AI_MODEL', GymAI_Config.DEFAULT_AI_MODEL, now],
      ['PROMPT_VERSION', GymAI_Config.PROMPT_VERSION, now],
      ['DAILY_TRIGGER_HOUR', '6', now],
      ['GOAL_TYPE_DEFAULT', 'fat_loss', now],
      ['AUTO_ADVICE_ENABLED', 'true', now]
    ];

    for (var n = 0; n < defaultConfigs.length; n++) {
      sheet.appendRow(defaultConfigs[n]);
    }
  }

  return {
    setupDatabase: setupDatabase,
    getRows: getRows,
    appendRow: appendRow,
    appendRows: appendRows,
    updateRow: updateRow,
    deleteRow: deleteRow,
    populateExerciseLibrary: populateExerciseLibrary,
    seedFullExerciseLibrary: seedFullExerciseLibrary,
    initBaiTapSheet: initBaiTapSheet,
    saveBaiTapBatch: saveBaiTapBatch,
    FULL_EXERCISE_CATALOG: FULL_EXERCISE_CATALOG,
    seedFoodDbIfEmpty: seedFoodDbIfEmpty
  };
})();

/**
 * Hàm toàn cục hỗ trợ chạy từ menu Apps Script hoặc Triggers để thiết lập database
 */
function gymAIDbSetup() {
  try {
    var res = GymAI_Database.setupDatabase();
    Logger.log('SETUP DATABASE THÀNH CÔNG: ' + JSON.stringify(res));
    return res;
  } catch (err) {
    Logger.log('LỖI KHI SETUP DATABASE: ' + (err.stack ? err.stack : err.message));
    throw err;
  }
}

/**
 * Hàm toàn cục nạp / bổ sung kho bài tập 60+ bài vào Sheet GYM_EXERCISES
 */
function gymAIPopulateExerciseLibrary(forceReset) {
  try {
    return GymAI_Database.populateExerciseLibrary(forceReset);
  } catch (err) {
    return GymAI_Validation.failure('Lỗi khi nạp thư viện bài tập: ' + err.message);
  }
}

/**
 * Hàm toàn cục khởi tạo Sheet BAITAP theo yêu cầu
 */
function gymAIInitBaiTapSheet(clearExisting) {
  try {
    var sheet = GymAI_Database.initBaiTapSheet(!!clearExisting);
    return GymAI_Validation.success({
      sheetName: sheet.getName(),
      rowCount: sheet.getLastRow()
    }, { message: 'Đã khởi tạo thành công Sheet BAITAP!' });
  } catch (err) {
    return GymAI_Validation.failure('Lỗi khi tạo Sheet BAITAP: ' + err.message);
  }
}
