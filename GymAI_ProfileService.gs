/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_ProfileService.gs
 * Chức năng: Quản lý hồ sơ người dùng (GYM_PROFILE)
 */

var GymAI_ProfileService = (function() {

  /**
   * Lấy thông tin hồ sơ người dùng hiện tại
   */
  function getProfile() {
    try {
      var rows = GymAI_Database.getRows(GymAI_Config.SHEETS.PROFILE);
      if (rows.length === 0) {
        return GymAI_Validation.success(null, { message: 'Chưa có thông tin hồ sơ.' });
      }
      // Vì là ứng dụng đơn người dùng ở bản đầu tiên, lấy bản ghi hồ sơ đầu tiên
      var profile = rows[0];
      return GymAI_Validation.success(profile);
    } catch (e) {
      return GymAI_Validation.failure('Không thể tải thông tin hồ sơ: ' + e.message);
    }
  }

  /**
   * Lưu hoặc cập nhật hồ sơ người dùng
   */
  function saveProfile(payload) {
    try {
      if (!payload || typeof payload !== 'object') {
        throw new Error('Dữ liệu hồ sơ không hợp lệ.');
      }

      var fullName = (payload.FullName || '').trim();
      if (!fullName) {
        throw new Error('Họ và tên không được để trống.');
      }

      var heightCm = GymAI_Validation.validateHeight(payload.HeightCm, 'Chiều cao');
      var goalWeightKg = GymAI_Validation.validateWeight(payload.GoalWeightKg, 'Cân nặng mục tiêu');
      var goalType = (payload.GoalType || 'fat_loss').trim();
      var activityLevel = (payload.ActivityLevel || 'moderate').trim();
      var experienceLevel = (payload.ExperienceLevel || 'beginner').trim();
      var availableMinutes = GymAI_Validation.validatePositiveInt(payload.AvailableMinutes || 60, 'Thời gian tập khả dụng', 15, 240);

      var equipmentJSON = '';
      if (typeof payload.EquipmentJSON === 'string') {
        equipmentJSON = payload.EquipmentJSON;
      } else if (Array.isArray(payload.EquipmentJSON) || typeof payload.EquipmentJSON === 'object') {
        equipmentJSON = JSON.stringify(payload.EquipmentJSON);
      } else {
        equipmentJSON = JSON.stringify(['dumbbell', 'barbell', 'bodyweight', 'bench']);
      }

      var now = GymAI_Validation.formatLocalDateTime(new Date());
      var rows = GymAI_Database.getRows(GymAI_Config.SHEETS.PROFILE);

      if (rows.length === 0) {
        // Tạo mới
        var newProfile = {
          UserID: GymAI_Validation.generateId('USER'),
          FullName: fullName,
          BirthDate: payload.BirthDate || '1995-01-01',
          Sex: payload.Sex || 'Nam',
          HeightCm: heightCm,
          GoalWeightKg: goalWeightKg,
          GoalType: goalType,
          ActivityLevel: activityLevel,
          ExperienceLevel: experienceLevel,
          EquipmentJSON: equipmentJSON,
          AvailableMinutes: availableMinutes,
          CreatedAt: now,
          UpdatedAt: now
        };
        GymAI_Database.appendRow(GymAI_Config.SHEETS.PROFILE, newProfile);
        return GymAI_Validation.success(newProfile, { message: 'Đã tạo hồ sơ người dùng mới thành công.' });
      } else {
        // Cập nhật bản ghi hiện có
        var existingUserId = rows[0].UserID;
        var updateData = {
          FullName: fullName,
          BirthDate: payload.BirthDate || rows[0].BirthDate,
          Sex: payload.Sex || rows[0].Sex,
          HeightCm: heightCm,
          GoalWeightKg: goalWeightKg,
          GoalType: goalType,
          ActivityLevel: activityLevel,
          ExperienceLevel: experienceLevel,
          EquipmentJSON: equipmentJSON,
          AvailableMinutes: availableMinutes,
          UpdatedAt: now
        };
        GymAI_Database.updateRow(GymAI_Config.SHEETS.PROFILE, 'UserID', existingUserId, updateData);
        return GymAI_Validation.success(updateData, { message: 'Đã cập nhật hồ sơ người dùng thành công.' });
      }
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi lưu hồ sơ: ' + e.message);
    }
  }

  return {
    getProfile: getProfile,
    saveProfile: saveProfile
  };
})();

/**
 * Các API toàn cục xuất khẩu cho google.script.run
 */
function gymAIGetProfile() {
  return GymAI_ProfileService.getProfile();
}

function gymAISaveProfile(payload) {
  return GymAI_ProfileService.saveProfile(payload);
}
