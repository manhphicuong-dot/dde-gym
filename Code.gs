/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: Code.gs
 * Chức năng: Entry point (doGet), Dashboard Aggregator API và Quản lý cài đặt cấu hình.
 */

/**
 * Web App Entry Point
 */
function doGet(e) {
  if (e && e.parameter && e.parameter.action) {
    return handleJsonApiRequest(e.parameter.action, e.parameter.args ? JSON.parse(e.parameter.args) : []);
  }
  var template;
  try {
    template = HtmlService.createTemplateFromFile('GymAI_Index');
  } catch (err) {
    template = HtmlService.createTemplateFromFile('GymAI_Index.html');
  }
  return template.evaluate()
    .setTitle('Dac Dac Gym AI')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/**
 * API Endpoint cho GitHub Pages & App ngoài gọi trực tiếp bằng fetch(POST)
 */
function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    return handleJsonApiRequest(body.action, body.args || []);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify(GymAI_Validation.failure('Lỗi API POST: ' + err.message)))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function handleJsonApiRequest(action, args) {
  try {
    if (!action || typeof action !== 'string' || action.indexOf('gymAI') !== 0) {
      throw new Error('Action không hợp lệ: ' + action);
    }
    var fn = globalThis[action];
    if (typeof fn !== 'function') {
      throw new Error('Không tìm thấy hàm API: ' + action);
    }
    var res = fn.apply(null, Array.isArray(args) ? args : []);
    return ContentService
      .createTextOutput(JSON.stringify(res))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify(GymAI_Validation.failure(err.message)))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Hàm hỗ trợ nhúng tệp HTML con vào tệp chính (Modular HTML)
 * Tự động tìm cả trường hợp tệp đặt tên là GymAI_Styles hoặc GymAI_Styles.html
 */
function include(filename) {
  var cleanName = filename.replace(/\.html$/i, '');
  try {
    return HtmlService.createHtmlOutputFromFile(cleanName).getContent();
  } catch (e1) {
    try {
      return HtmlService.createHtmlOutputFromFile(cleanName + '.html').getContent();
    } catch (e2) {
      throw new Error('Không tìm thấy tệp HTML có tên "' + cleanName + '". Hãy kiểm tra xem bạn đã bấm nút (+) chọn HTML và đặt tên là ' + cleanName + ' chưa.');
    }
  }
}

/**
 * MODULE A — DASHBOARD API
 * Đọc dữ liệu nhanh, tuyệt đối KHÔNG gọi AI API khi mở dashboard
 */
function gymAIGetDashboard() {
  try {
    var todayStr = GymAI_Validation.formatLocalDate(new Date());

    // 1. Hồ sơ người dùng
    var profile = null;
    try {
      var profileRes = GymAI_ProfileService.getProfile();
      profile = (profileRes && profileRes.ok) ? profileRes.data : null;
    } catch (eProf) {
      profile = null;
    }

    // 2. Lịch sử cân đo gần nhất
    var latestBody = null;
    try {
      var bodyLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.BODY_LOG) || [];
      if (bodyLogs.length > 0) {
        bodyLogs.sort(function(a, b) {
          var tA = a.DateTime ? new Date(a.DateTime).getTime() : 0;
          var tB = b.DateTime ? new Date(b.DateTime).getTime() : 0;
          return tB - tA;
        });
        latestBody = bodyLogs[0];
      }
    } catch (eBody) {
      latestBody = null;
    }

    // 3. Dinh dưỡng hôm nay
    var nutrition = null;
    try {
      var nutritionRes = GymAI_NutritionService.getNutritionSummary(todayStr);
      nutrition = (nutritionRes && nutritionRes.ok) ? nutritionRes.data : null;
    } catch (eNutri) {
      nutrition = null;
    }

    // 4. Kế hoạch hôm nay
    var todayPlan = null;
    try {
      var planRes = GymAI_PlanService.getDailyPlan(todayStr);
      todayPlan = (planRes && planRes.ok) ? planRes.data : null;
    } catch (ePlan) {
      todayPlan = null;
    }

    // 5. Buổi tập & Session đang chạy
    var activeSession = null;
    try {
      var activeSessionRes = GymAI_WorkoutService.getActiveSession();
      activeSession = (activeSessionRes && activeSessionRes.ok) ? activeSessionRes.data : null;
    } catch (eSession) {
      activeSession = null;
    }

    // 6. Tổng hợp ngày & Lời khuyên AI gần nhất đã lưu
    var todaySummary = null;
    try {
      var summaries = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_SUMMARY) || [];
      for (var s = 0; s < summaries.length; s++) {
        if (String(summaries[s].Date) === todayStr) {
          todaySummary = summaries[s];
          break;
        }
      }
    } catch (eSum) {
      todaySummary = null;
    }

    var latestSavedAdvice = null;
    try {
      var aiLogs = GymAI_Database.getRows(GymAI_Config.SHEETS.AI_LOG) || [];
      for (var a = aiLogs.length - 1; a >= 0; a--) {
        if (aiLogs[a].Status === 'success' && aiLogs[a].ResultJSON) {
          try {
            latestSavedAdvice = JSON.parse(aiLogs[a].ResultJSON);
            latestSavedAdvice._createdAt = aiLogs[a].CreatedAt;
            break;
          } catch (eJson) {}
        }
      }
    } catch (eAi) {
      latestSavedAdvice = null;
    }

    var dashboardData = {
      todayDate: todayStr,
      profile: profile,
      latestBody: latestBody,
      weightTrend7D: todaySummary ? todaySummary.WeightTrend7D : null,
      nutrition: nutrition,
      todayPlan: todayPlan,
      activeSession: activeSession,
      todaySummary: todaySummary,
      latestSavedAdvice: latestSavedAdvice
    };

    return GymAI_Validation.success(dashboardData);
  } catch (e) {
    // Luôn trả về dữ liệu an toàn thay vì làm sập trang
    return GymAI_Validation.success({
      todayDate: GymAI_Validation.formatLocalDate(new Date()),
      profile: null,
      latestBody: null,
      weightTrend7D: null,
      nutrition: null,
      todayPlan: null,
      activeSession: null,
      todaySummary: null,
      latestSavedAdvice: null
    });
  }
}

/**
 * Lấy cấu hình hệ thống hiện tại
 */
function gymAIGetSettings() {
  try {
    var apiKey = GymAI_Config.getGeminiApiKey();
    var maskedKey = apiKey ? (apiKey.substring(0, 4) + '...' + apiKey.substring(apiKey.length - 4)) : '';
    var model = GymAI_Config.getProperty('AI_MODEL', GymAI_Config.DEFAULT_AI_MODEL);
    var triggerHour = GymAI_Config.getProperty('DAILY_TRIGGER_HOUR', '6');
    var autoEnabled = GymAI_Config.getProperty('AUTO_ADVICE_ENABLED', 'true');
    var spreadsheetId = GymAI_Config.getProperty('SPREADSHEET_ID', '') || GymAI_Config.DEFAULT_SPREADSHEET_ID || '';

    var keysCount = (typeof GeminiConfig !== 'undefined' && GeminiConfig.getApiKeys) ?
      GeminiConfig.getApiKeys('standard').length : (apiKey ? 1 : 0);

    return GymAI_Validation.success({
      hasApiKey: !!apiKey,
      maskedApiKey: maskedKey,
      apiKeysCount: keysCount,
      model: model,
      triggerHour: triggerHour,
      autoEnabled: autoEnabled === 'true',
      spreadsheetId: spreadsheetId
    });
  } catch (e) {
    return GymAI_Validation.failure('Lỗi khi tải cài đặt: ' + e.message);
  }
}

/**
 * Lưu cấu hình hệ thống
 */
function gymAISaveSettings(payload) {
  try {
    if (!payload || typeof payload !== 'object') {
      throw new Error('Dữ liệu cài đặt không hợp lệ.');
    }

    if (payload.geminiApiKey && payload.geminiApiKey.trim() !== '') {
      var parsedKeys = payload.geminiApiKey.split(/[,;\n\r]+/).map(function(k) { return k.trim(); }).filter(Boolean);
      if (parsedKeys.length > 0) {
        GymAI_Config.setProperty('GEMINI_API_KEYS', parsedKeys.join(','));
        GymAI_Config.setProperty('GEMINI_API_KEY', parsedKeys[0]);
      }
    }

    if (payload.model) {
      GymAI_Config.setProperty('AI_MODEL', payload.model.trim());
    }

    if (payload.spreadsheetId !== undefined) {
      GymAI_Config.setProperty('SPREADSHEET_ID', payload.spreadsheetId.trim());
    }

    if (payload.triggerHour !== undefined) {
      GymAI_Config.setProperty('DAILY_TRIGGER_HOUR', String(payload.triggerHour));
      // Cập nhật lại trigger nếu đã có
      GymAI_Automation.setupDailyTrigger();
    }

    if (payload.autoEnabled !== undefined) {
      GymAI_Config.setProperty('AUTO_ADVICE_ENABLED', payload.autoEnabled ? 'true' : 'false');
    }

    return GymAI_Validation.success(null, { message: 'Đã lưu cấu hình thành công.' });
  } catch (e) {
    return GymAI_Validation.failure('Lỗi khi lưu cấu hình: ' + e.message);
  }
}
