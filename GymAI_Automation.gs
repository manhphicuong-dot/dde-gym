/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_Automation.gs
 * Chức năng: Thiết lập và thực thi tự động hóa hàng ngày (Time-driven Triggers) vào 06:00 - 07:00 sáng.
 */

var GymAI_Automation = (function() {

  /**
   * Quy trình chạy tự động mỗi ngày (Daily Automation)
   */
  function runDailyAutomation() {
    var todayStr = GymAI_Validation.formatLocalDate(new Date());

    try {
      // 1. Kiểm tra cấu hình có bật tự động hóa không
      var isAutoEnabled = GymAI_Config.getProperty('AUTO_ADVICE_ENABLED', 'true');
      if (isAutoEnabled !== 'true') {
        return GymAI_Validation.success({ skipped: true, reason: 'Chế độ tự động hóa đang tắt.' });
      }

      // 2. Kiểm tra xem hôm nay đã có kế hoạch AI chưa (Tránh chạy trùng)
      var plans = GymAI_Database.getRows(GymAI_Config.SHEETS.DAILY_PLANS);
      var alreadyPlanned = false;
      for (var i = 0; i < plans.length; i++) {
        if (String(plans[i].PlanDate) === todayStr && plans[i].Source === 'AI') {
          alreadyPlanned = true;
          break;
        }
      }

      if (alreadyPlanned) {
        return GymAI_Validation.success({ skipped: true, reason: 'Kế hoạch ngày hôm nay (' + todayStr + ') đã tồn tại.' });
      }

      // 3. Cập nhật dữ liệu tổng hợp
      GymAI_Analytics.refreshDailySummary(todayStr);

      return GymAI_Validation.success({ refreshed: true, date: todayStr });
    } catch (e) {
      return GymAI_Validation.failure('Lỗi quy trình tự động hóa hàng ngày: ' + e.message);
    }
  }

  /**
   * Tạo Trigger chạy tự động mỗi ngày vào 6 giờ sáng
   */
  function setupDailyTrigger() {
    removeDailyTrigger(); // Xóa trigger cũ nếu có

    var triggerHour = parseInt(GymAI_Config.getProperty('DAILY_TRIGGER_HOUR', '6'), 10);
    ScriptApp.newTrigger('gymAIRunDailyAutomation')
      .timeBased()
      .atHour(triggerHour)
      .everyDays(1)
      .inTimezone(GymAI_Config.TIMEZONE)
      .create();

    return GymAI_Validation.success({ message: 'Đã thiết lập Trigger tự động chạy hàng ngày vào lúc ' + triggerHour + ':00 sáng.' });
  }

  /**
   * Xóa Trigger tự động nếu không còn sử dụng
   */
  function removeDailyTrigger() {
    var triggers = ScriptApp.getProjectTriggers();
    var count = 0;
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === 'gymAIRunDailyAutomation') {
        ScriptApp.deleteTrigger(triggers[i]);
        count++;
      }
    }
    return GymAI_Validation.success({ deletedTriggers: count });
  }

  return {
    runDailyAutomation: runDailyAutomation,
    setupDailyTrigger: setupDailyTrigger,
    removeDailyTrigger: removeDailyTrigger
  };
})();

/**
 * Các API toàn cục xuất khẩu cho google.script.run & Script Triggers
 */
function gymAIRunDailyAutomation() {
  return GymAI_Automation.runDailyAutomation();
}

function gymAISetupDailyTrigger() {
  return GymAI_Automation.setupDailyTrigger();
}

function gymAIRemoveDailyTrigger() {
  return GymAI_Automation.removeDailyTrigger();
}
