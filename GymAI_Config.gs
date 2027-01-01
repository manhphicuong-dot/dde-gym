/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_Config.gs
 * Chức năng: Quản lý cấu hình toàn cục, tên bảng Google Sheets, Model AI và Script Properties.
 */

var GymAI_Config = (function() {
  var TIMEZONE = 'Asia/Ho_Chi_Minh';
  
  var SHEETS = {
    PROFILE: 'GYM_PROFILE',
    BODY_LOG: 'GYM_BODY_LOG',
    WORKOUT_SESSIONS: 'GYM_WORKOUT_SESSIONS',
    WORKOUT_DETAILS: 'GYM_WORKOUT_DETAILS',
    FOOD_LOG: 'GYM_FOOD_LOG',
    FOOD_DB: 'GYM_FOOD_DB',
    EXERCISES: 'GYM_EXERCISES',
    DAILY_PLANS: 'GYM_DAILY_PLANS',
    AI_LOG: 'GYM_AI_LOG',
    DAILY_SUMMARY: 'GYM_DAILY_SUMMARY',
    CONFIG: 'GYM_CONFIG',
    WEEKLY_PLANS: 'GYM_WEEKLY_PLANS',
    DAILY_PLAN_DETAILS: 'GYM_DAILY_PLAN_DETAILS',
    PLAN_CHANGE_LOG: 'GYM_PLAN_CHANGE_LOG',
    BAITAP: 'BAITAP'
  };

  // Cấu trúc cột bắt buộc cho từng Sheet database (Schema)
  var SCHEMAS = {};
  SCHEMAS[SHEETS.BAITAP] = [
    'ExerciseID', 'ExerciseName', 'MuscleGroup', 'Equipment',
    'DefaultSets', 'DefaultReps', 'RestSeconds', 'Instructions',
    'Difficulty', 'Source', 'CreatedAt'
  ];

  SCHEMAS[SHEETS.PROFILE] = [
    'UserID', 'FullName', 'BirthDate', 'Sex', 'HeightCm', 'GoalWeightKg',
    'GoalType', 'ActivityLevel', 'ExperienceLevel', 'EquipmentJSON',
    'AvailableMinutes', 'CreatedAt', 'UpdatedAt'
  ];

  SCHEMAS[SHEETS.BODY_LOG] = [
    'LogID', 'DateTime', 'WeightKg', 'HeightCm', 'WaistCm',
    'SleepHours', 'EnergyLevel', 'MuscleSoreness', 'Notes', 'Source'
  ];

  SCHEMAS[SHEETS.WORKOUT_SESSIONS] = [
    'SessionID', 'Date', 'StartAt', 'EndAt', 'PausedSeconds',
    'DurationMinutes', 'Status', 'RPE', 'Notes', 'CreatedAt'
  ];

  SCHEMAS[SHEETS.WORKOUT_DETAILS] = [
    'DetailID', 'SessionID', 'ExerciseID', 'ExerciseName', 'MuscleGroup',
    'SetNumber', 'Reps', 'WeightKg', 'DurationSeconds', 'RestSeconds',
    'Completed', 'RPE', 'Notes'
  ];

  SCHEMAS[SHEETS.FOOD_LOG] = [
    'FoodLogID', 'DateTime', 'MealType', 'FoodID', 'FoodName',
    'Quantity', 'Unit', 'Calories', 'ProteinG', 'CarbsG', 'FatG',
    'DataSource', 'Verified'
  ];

  SCHEMAS[SHEETS.FOOD_DB] = [
    'FoodID', 'FoodName', 'ServingQuantity', 'ServingUnit',
    'CaloriesPerServing', 'ProteinPerServing', 'CarbsPerServing', 'FatPerServing',
    'Source', 'UpdatedAt'
  ];

  SCHEMAS[SHEETS.EXERCISES] = [
    'ExerciseID', 'Name', 'MuscleGroup', 'ExerciseType', 'Difficulty',
    'Equipment', 'Instructions', 'DefaultSets', 'DefaultReps', 'RestSeconds',
    'SafetyNotes', 'Active'
  ];

  SCHEMAS[SHEETS.DAILY_PLANS] = [
    'PlanID', 'PlanDate', 'CreatedAt', 'Source', 'Goal', 'WorkoutType',
    'ExercisePlanJSON', 'CalorieTarget', 'ProteinTargetG', 'RecoveryAdvice',
    'Status', 'AcceptedAt', 'CompletedAt'
  ];

  SCHEMAS[SHEETS.AI_LOG] = [
    'AdviceID', 'CreatedAt', 'TriggerType', 'InputHash', 'InputSummaryJSON',
    'PromptVersion', 'Model', 'ResultJSON', 'Status', 'ErrorMessage', 'DurationMs'
  ];

  SCHEMAS[SHEETS.DAILY_SUMMARY] = [
    'Date', 'WeightKg', 'WeightTrend7D', 'CaloriesConsumed', 'ProteinG',
    'WorkoutMinutes', 'WorkoutCount', 'SleepHours', 'Readiness',
    'DataCompleteness', 'UpdatedAt'
  ];

  SCHEMAS[SHEETS.CONFIG] = [
    'ConfigKey', 'ConfigValue', 'UpdatedAt'
  ];

  SCHEMAS[SHEETS.WEEKLY_PLANS] = [
    'WeeklyPlanID', 'WeekStartDate', 'WeekEndDate', 'Version', 'Source',
    'Status', 'WeeklySummary', 'CreatedAt', 'ConfirmedAt', 'SupersedesPlanID'
  ];

  SCHEMAS[SHEETS.DAILY_PLAN_DETAILS] = [
    'DailyPlanID', 'WeeklyPlanID', 'Date', 'MuscleGroup', 'WorkoutType',
    'ExercisePlanJSON', 'DurationMinutes', 'Status', 'AdjustmentReason', 'CreatedAt'
  ];

  SCHEMAS[SHEETS.PLAN_CHANGE_LOG] = [
    'ChangeID', 'WeeklyPlanID', 'DailyPlanID', 'OriginalPlanJSON',
    'ProposedPlanJSON', 'UserRequest', 'AIReason', 'Status', 'CreatedAt', 'ConfirmedAt'
  ];

  var DEFAULT_AI_MODEL = 'gemini-2.5-flash';
  var PROMPT_VERSION = 'v1.0.0';

  var DEFAULT_SPREADSHEET_ID = '1sQdGEIyEIOW8HvVvtBOplhkVim1DarCEELcP-mqCz4E';

  /**
   * Lấy Spreadsheet chứa cơ sở dữ liệu
   */
  function getSpreadsheet() {
    var props = PropertiesService.getScriptProperties();
    var explicitId = props.getProperty('SPREADSHEET_ID');
    if (explicitId && explicitId.trim() !== '') {
      try {
        return SpreadsheetApp.openById(explicitId.trim());
      } catch (errOpen) {
        // Nếu ID cũ không mở được thì fallback
      }
    }
    // Nếu ứng dụng được gắn trực tiếp vào Google Sheets (Container-bound script)
    try {
      var active = SpreadsheetApp.getActiveSpreadsheet();
      if (active) return active;
    } catch (e) {}

    // Dùng Spreadsheet mặc định đã cấu hình cho dự án
    if (DEFAULT_SPREADSHEET_ID) {
      try {
        var defSs = SpreadsheetApp.openById(DEFAULT_SPREADSHEET_ID);
        props.setProperty('SPREADSHEET_ID', DEFAULT_SPREADSHEET_ID);
        return defSs;
      } catch (errDef) {}
    }

    // Fallback cuối cùng nếu không mở được
    var newSs = SpreadsheetApp.create('Gym AI Coach Database');
    props.setProperty('SPREADSHEET_ID', newSs.getId());
    return newSs;
  }

  /**
   * Lấy cấu hình từ Script Properties
   */
  function getProperty(key, defaultValue) {
    var val = PropertiesService.getScriptProperties().getProperty(key);
    return (val !== null && val !== undefined) ? val : defaultValue;
  }

  /**
   * Lưu cấu hình vào Script Properties
   */
  function setProperty(key, value) {
    PropertiesService.getScriptProperties().setProperty(key, String(value));
  }

  /**
   * Lấy Gemini API Key: Lấy từ GeminiConfig (GeminiEngine.gs), fallback sang Script Properties
   */
  function getGeminiApiKey() {
    try {
      if (typeof GeminiConfig !== 'undefined' && GeminiConfig.getApiKeys) {
        var keys = GeminiConfig.getApiKeys('standard');
        if (keys && keys.length > 0) return keys[0];
      }
    } catch (e) {}
    var propKey = getProperty('GEMINI_API_KEY', '');
    return propKey ? propKey.trim() : '';
  }

  return {
    TIMEZONE: TIMEZONE,
    SHEETS: SHEETS,
    SCHEMAS: SCHEMAS,
    DEFAULT_AI_MODEL: DEFAULT_AI_MODEL,
    DEFAULT_SPREADSHEET_ID: DEFAULT_SPREADSHEET_ID,
    PROMPT_VERSION: PROMPT_VERSION,
    getSpreadsheet: getSpreadsheet,
    getProperty: getProperty,
    setProperty: setProperty,
    getGeminiApiKey: getGeminiApiKey
  };
})();
