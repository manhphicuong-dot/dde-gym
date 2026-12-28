/**
 * Gym AI – Personal Fitness & Fat Loss Coach
 * Module: GymAI_Validation.gs
 * Chức năng: Chuẩn hóa phản hồi API, kiểm thực dữ liệu đầu vào và quản lý LockService an toàn.
 */

var GymAI_Validation = (function() {

  /**
   * Tạo phản hồi API thành công chuẩn
   */
  function success(data, meta) {
    return {
      ok: true,
      data: data !== undefined ? data : {},
      error: null,
      meta: meta || { timestamp: new Date().toISOString() }
    };
  }

  /**
   * Tạo phản hồi API thất bại chuẩn
   */
  function failure(errorMessage, meta) {
    return {
      ok: false,
      data: null,
      error: errorMessage || 'Đã có lỗi không xác định xảy ra.',
      meta: meta || { timestamp: new Date().toISOString() }
    };
  }

  var _isScriptLockHeld = false;

  /**
   * Thực thi khối mã lệnh an toàn có sử dụng LockService để tránh xung đột ghi
   */
  function withLock(callback, timeoutMs) {
    // Nếu trong cùng ngữ cảnh thực thi đã giữ lock, thực thi trực tiếp tránh deadlock hoặc nhả lock sớm
    if (_isScriptLockHeld) {
      return callback();
    }

    var lock = LockService.getScriptLock();
    var waitTime = timeoutMs || 15000;
    var acquired = false;
    try {
      acquired = lock.tryLock(waitTime);
      if (!acquired) {
        throw new Error('Hệ thống đang bận xử lý yêu cầu khác, vui lòng thử lại sau giây lát.');
      }
      _isScriptLockHeld = true;
      return callback();
    } finally {
      if (acquired) {
        _isScriptLockHeld = false;
        try {
          lock.releaseLock();
        } catch (e) {
          // Bỏ qua nếu lock đã tự giải phóng
        }
      }
    }
  }

  /**
   * Tạo UUID / ID duy nhất cho các bản ghi
   */
  function generateId(prefix) {
    var p = prefix ? prefix + '_' : 'ID_';
    var dateStr = Utilities.formatDate(new Date(), GymAI_Config.TIMEZONE, 'yyyyMMdd_HHmmss');
    var randomSuffix = Math.random().toString(36).substring(2, 8).toUpperCase();
    return p + dateStr + '_' + randomSuffix;
  }

  /**
   * Chuẩn hóa và validate số cân nặng (Kg)
   */
  function validateWeight(val, fieldName) {
    var name = fieldName || 'Cân nặng';
    var num = parseFloat(val);
    if (isNaN(num) || num < 25 || num > 300) {
      throw new Error(name + ' phải là số hợp lệ từ 25 kg đến 300 kg.');
    }
    return Math.round(num * 100) / 100;
  }

  /**
   * Chuẩn hóa và validate chiều cao (Cm)
   */
  function validateHeight(val, fieldName) {
    var name = fieldName || 'Chiều cao';
    var num = parseFloat(val);
    if (isNaN(num) || num < 100 || num > 250) {
      throw new Error(name + ' phải là số hợp lệ từ 100 cm đến 250 cm.');
    }
    return Math.round(num * 10) / 10;
  }

  /**
   * Validate số nguyên dương
   */
  function validatePositiveInt(val, fieldName, min, max) {
    var name = fieldName || 'Giá trị';
    var num = parseInt(val, 10);
    var minVal = (min !== undefined) ? min : 1;
    var maxVal = (max !== undefined) ? max : 999999;
    if (isNaN(num) || num < minVal || num > maxVal) {
      throw new Error(name + ' phải là số nguyên trong khoảng ' + minVal + ' - ' + maxVal + '.');
    }
    return num;
  }

  /**
   * Validate số thực không âm (Calo, Protein, Carbs, Fat)
   */
  function validateNonNegativeNumber(val, fieldName, max) {
    var name = fieldName || 'Giá trị';
    var num = parseFloat(val);
    var maxVal = (max !== undefined) ? max : 10000;
    if (isNaN(num) || num < 0 || num > maxVal) {
      throw new Error(name + ' phải là số không âm và không vượt quá ' + maxVal + '.');
    }
    return Math.round(num * 100) / 100;
  }

  /**
   * Chuẩn hóa ngày giờ theo định dạng YYYY-MM-DD
   */
  function formatLocalDate(dateObj) {
    var d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    if (isNaN(d.getTime())) {
      d = new Date();
    }
    return Utilities.formatDate(d, GymAI_Config.TIMEZONE, 'yyyy-MM-dd');
  }

  /**
   * Chuẩn hóa ngày giờ theo định dạng YYYY-MM-DD HH:mm:ss
   */
  function formatLocalDateTime(dateObj) {
    var d = dateObj instanceof Date ? dateObj : new Date(dateObj);
    if (isNaN(d.getTime())) {
      d = new Date();
    }
    return Utilities.formatDate(d, GymAI_Config.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
  }

  /**
   * Trích xuất ngày chuẩn YYYY-MM-DD từ bất kỳ kiểu dữ liệu nào (Date object, chuỗi ISO, chuỗi Apps Script)
   */
  function normalizeDateStr(val) {
    if (!val) return '';
    if (val instanceof Date) {
      return Utilities.formatDate(val, GymAI_Config.TIMEZONE, 'yyyy-MM-dd');
    }
    var s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      return s.substring(0, 10);
    }
    var d = new Date(s);
    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(d, GymAI_Config.TIMEZONE, 'yyyy-MM-dd');
    }
    return s.length >= 10 ? s.substring(0, 10) : s;
  }

  /**
   * Kiểm tra tính hợp lệ của trạng thái buổi tập
   */
  var VALID_SESSION_STATUSES = ['planned', 'in_progress', 'paused', 'completed', 'cancelled'];
  function validateSessionStatus(status) {
    if (!status || VALID_SESSION_STATUSES.indexOf(String(status).toLowerCase()) === -1) {
      throw new Error('Trạng thái buổi tập không hợp lệ: ' + status);
    }
    return String(status).toLowerCase();
  }

  return {
    success: success,
    failure: failure,
    withLock: withLock,
    generateId: generateId,
    validateWeight: validateWeight,
    validateHeight: validateHeight,
    validatePositiveInt: validatePositiveInt,
    validateNonNegativeNumber: validateNonNegativeNumber,
    formatLocalDate: formatLocalDate,
    formatLocalDateTime: formatLocalDateTime,
    normalizeDateStr: normalizeDateStr,
    validateSessionStatus: validateSessionStatus
  };
})();
