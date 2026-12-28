/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_BodyService.gs
 * Chức năng: Quản lý lịch sử thể trạng (GYM_BODY_LOG), cân nặng, chiều cao, vòng eo, giấc ngủ và hồi phục.
 */

var GymAI_BodyService = (function() {

  /**
   * Lưu một bản ghi thể trạng mới vào GYM_BODY_LOG
   * Quy tắc: Luôn tạo bản ghi mới, không ghi đè lịch sử đo cũ.
   */
  function saveBodyLog(payload) {
    try {
      if (!payload || typeof payload !== 'object') {
        throw new Error('Dữ liệu cân đo không hợp lệ.');
      }

      var weightKg = GymAI_Validation.validateWeight(payload.WeightKg, 'Cân nặng');
      
      var heightCm = '';
      if (payload.HeightCm) {
        heightCm = GymAI_Validation.validateHeight(payload.HeightCm, 'Chiều cao');
      }

      var waistCm = '';
      if (payload.WaistCm) {
        waistCm = GymAI_Validation.validateNonNegativeNumber(payload.WaistCm, 'Vòng eo', 200);
      }

      var sleepHours = 7.0;
      if (payload.SleepHours !== undefined && payload.SleepHours !== '') {
        sleepHours = GymAI_Validation.validateNonNegativeNumber(payload.SleepHours, 'Số giờ ngủ', 24);
      }

      var energyLevel = GymAI_Validation.validatePositiveInt(payload.EnergyLevel || 3, 'Mức năng lượng', 1, 5);
      var muscleSoreness = GymAI_Validation.validatePositiveInt(payload.MuscleSoreness || 1, 'Mức độ đau mỏi', 1, 5);
      var notes = (payload.Notes || '').trim();
      var source = (payload.Source || 'user_manual').trim();

      var recordDateTime = payload.DateTime ? 
        GymAI_Validation.formatLocalDateTime(payload.DateTime) : 
        GymAI_Validation.formatLocalDateTime(new Date());

      var newLog = {
        LogID: GymAI_Validation.generateId('LOG'),
        DateTime: recordDateTime,
        WeightKg: weightKg,
        HeightCm: heightCm,
        WaistCm: waistCm,
        SleepHours: sleepHours,
        EnergyLevel: energyLevel,
        MuscleSoreness: muscleSoreness,
        Notes: notes,
        Source: source
      };

      GymAI_Database.appendRow(GymAI_Config.SHEETS.BODY_LOG, newLog);

      // Cập nhật tổng hợp ngày tương ứng
      var recordDate = recordDateTime.split(' ')[0];
      try {
        GymAI_Analytics.refreshDailySummary(recordDate);
      } catch (err) {
        // Không để lỗi tổng hợp làm gián đoạn việc lưu nhật ký
      }

      return GymAI_Validation.success(newLog, { message: 'Đã lưu chỉ số thể trạng thành công.' });
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi lưu thể trạng: ' + e.message);
    }
  }

  /**
   * Lấy lịch sử thể trạng có phân trang/bộ lọc
   */
  function getBodyHistory(filters) {
    try {
      var rows = GymAI_Database.getRows(GymAI_Config.SHEETS.BODY_LOG);
      if (rows.length === 0) {
        return GymAI_Validation.success({
          logs: [],
          stats: {
            count: 0,
            latestWeight: null,
            averageWeight: null,
            warning: 'Chưa có dữ liệu cân đo.'
          }
        });
      }

      // Sắp xếp giảm dần theo thời gian (mới nhất lên đầu)
      rows.sort(function(a, b) {
        return new Date(b.DateTime).getTime() - new Date(a.DateTime).getTime();
      });

      var filtered = rows;
      var days = filters && filters.days ? parseInt(filters.days, 10) : 30;
      if (days > 0) {
        var cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - days);
        filtered = rows.filter(function(r) {
          return new Date(r.DateTime).getTime() >= cutoff.getTime();
        });
      }

      // Thống kê nhanh
      var weights = [];
      for (var i = 0; i < filtered.length; i++) {
        var w = parseFloat(filtered[i].WeightKg);
        if (!isNaN(w)) weights.push(w);
      }

      var sum = weights.reduce(function(a, b) { return a + b; }, 0);
      var avg = weights.length > 0 ? Math.round((sum / weights.length) * 100) / 100 : null;
      var latest = weights.length > 0 ? weights[0] : null;

      // Cảnh báo nếu có biến động bất thường
      var warning = null;
      if (weights.length < 3) {
        warning = 'Chưa đủ dữ liệu (tối thiểu 3 lần cân trong tuần) để đánh giá xu hướng mỡ chính xác.';
      } else if (weights.length >= 2) {
        var diff = Math.abs(weights[0] - weights[1]);
        if (diff >= 2.0) {
          warning = 'Cân nặng chênh lệch ' + diff.toFixed(1) + 'kg so với lần đo liền trước. Đây phần lớn là nước/thức ăn tiêu hoá, không phải mỡ tăng/giảm đột ngột.';
        }
      }

      return GymAI_Validation.success({
        logs: filtered,
        stats: {
          count: filtered.length,
          latestWeight: latest,
          averageWeight: avg,
          warning: warning
        }
      });
    } catch (e) {
      return GymAI_Validation.failure('Lỗi khi tải lịch sử thể trạng: ' + e.message);
    }
  }

  return {
    saveBodyLog: saveBodyLog,
    getBodyHistory: getBodyHistory
  };
})();

/**
 * Các API toàn cục xuất khẩu cho google.script.run
 */
function gymAISaveBodyLog(payload) {
  return GymAI_BodyService.saveBodyLog(payload);
}

function gymAIGetBodyHistory(filters) {
  return GymAI_BodyService.getBodyHistory(filters);
}
