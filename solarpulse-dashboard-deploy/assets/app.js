// SolarPulse Dashboard - App Logic
// 实时指标更新 + AI 运维助手交互

(function () {
  // ===== 实时时钟 =====
  function updateClock() {
    var now = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    var s = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) +
      ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
    var el = document.getElementById('current-time');
    if (el) el.textContent = s;
  }
  setInterval(updateClock, 1000);
  updateClock();

  // ===== 计算并更新指标卡 =====
  function updateMetrics() {
    var data = window.SolarPulseData;
    if (!data) return;

    var capacity = data.capacity;
    var nowHour = data.nowHour;
    var actual = data.actual;
    var predicted = data.predicted;

    // 找到当前时刻最近点
    var nowLabel = String(Math.floor(nowHour)).padStart(2, '0') + ':' +
      String(Math.round((nowHour - Math.floor(nowHour)) * 60)).padStart(2, '0');

    var currentPower = 0;
    var currentPred = 0;
    for (var i = actual.length - 1; i >= 0; i--) {
      if (actual[i][1] != null) {
        currentPower = actual[i][1];
        currentPred = predicted[i][1];
        break;
      }
    }

    // 当前总功率
    document.getElementById('m-power').innerHTML =
      currentPower.toFixed(2) + '<span class="metric-unit">MW</span>';

    // 负载率
    var loadRate = (currentPower / capacity * 100);
    document.getElementById('m-loadrate').textContent = loadRate.toFixed(1) + '%';

    // 与预测偏差
    var dev = ((currentPower - currentPred) / currentPred * 100);
    var devEl = document.getElementById('m-deviation');
    devEl.textContent = (dev >= 0 ? '+' : '') + dev.toFixed(1) + '%';
    devEl.className = 'metric-trend ' + (dev >= 0 ? 'up' : 'down');

    // 累计发电量（梯形积分，5min 步长）
    var energy = 0;
    var energyPlanned = 0;
    var stepHour = 5 / 60;
    for (var j = 0; j < actual.length; j++) {
      if (actual[j][1] != null) energy += actual[j][1] * stepHour;
      energyPlanned += predicted[j][1] * stepHour;
    }
    document.getElementById('m-energy').innerHTML =
      energy.toFixed(2) + '<span class="metric-unit">MWh</span>';

    // 与计划偏差（仅对比已发生时段对应的计划）
    var energyPlannedSoFar = 0;
    for (var k = 0; k < actual.length; k++) {
      if (actual[k][1] != null) energyPlannedSoFar += predicted[k][1] * stepHour;
    }
    var ePct = ((energy - energyPlannedSoFar) / energyPlannedSoFar * 100);
    var eEl = document.getElementById('m-energy-trend');
    eEl.textContent = (ePct >= 0 ? '+' : '') + ePct.toFixed(1) + '%';
    eEl.className = 'metric-trend ' + (ePct >= 0 ? 'up' : 'down');

    // PR (Performance Ratio) 简化估算
    var pr = (energy / energyPlanned * 0.87);
    document.getElementById('m-pr').textContent = pr.toFixed(3);

    // 当前辐照（基于功率反推）
    var irr = Math.round(currentPower / capacity * 1000 / 0.87);
    document.getElementById('m-irr').textContent = irr + ' W/m²';

    // MAPE (预测精度)
    var totalErr = 0, totalCount = 0;
    for (var m = 0; m < actual.length; m++) {
      if (actual[m][1] != null && predicted[m][1] > 0.1) {
        totalErr += Math.abs(actual[m][1] - predicted[m][1]) / predicted[m][1];
        totalCount++;
      }
    }
    var mape = totalCount > 0 ? (totalErr / totalCount * 100) : 0;
    var accuracy = (100 - mape).toFixed(1);
    document.getElementById('m-mape').innerHTML =
      accuracy + '<span class="metric-unit">%</span>';
  }

  setTimeout(updateMetrics, 100);

  // ===== AI 运维助手 =====
  var chatMessages = document.getElementById('chat-messages');
  var chatInput = document.getElementById('chat-input');
  var chatSend = document.getElementById('chat-send');
  var quickPrompts = document.querySelectorAll('.quick-prompt');

  function appendMessage(role, html) {
    var msg = document.createElement('div');
    msg.className = 'msg ' + role;
    var avatar = role === 'bot' ? 'AI' : '我';
    msg.innerHTML =
      '<div class="msg-avatar">' + avatar + '</div>' +
      '<div class="msg-bubble">' + html + '</div>';
    chatMessages.appendChild(msg);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return msg;
  }

  function appendTyping() {
    var msg = document.createElement('div');
    msg.className = 'msg bot';
    msg.id = 'typing-indicator';
    msg.innerHTML =
      '<div class="msg-avatar">AI</div>' +
      '<div class="msg-bubble">' +
      '<span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>' +
      '</div>';
    chatMessages.appendChild(msg);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    return msg;
  }

  function removeTyping() {
    var t = document.getElementById('typing-indicator');
    if (t) t.remove();
  }

  // ===== AI 智能回复（基于实际数据生成专业分析） =====
  function generateAIResponse(question) {
    var data = window.SolarPulseData;
    var q = question.toLowerCase();

    // 计算异常时段的具体损失
    var anomaly = data.anomaly;
    var anomalyLoss = 0;
    var stepHour = 5 / 60;
    for (var i = 0; i < data.actual.length; i++) {
      var label = data.actual[i][0];
      var hh = parseInt(label.split(':')[0], 10);
      var mm = parseInt(label.split(':')[1], 10);
      var t = hh + mm / 60;
      if (t >= 14.0 && t <= 14.83 && data.actual[i][1] != null) {
        anomalyLoss += (data.predicted[i][1] - data.actual[i][1]) * stepHour;
      }
    }

    // ----- 异常分析 -----
    if (q.includes('异常') || q.includes('分析今日') || q.includes('为什么') || q.includes('下跌')) {
      return (
        '<strong>📊 今日发电异常分析报告</strong><br><br>' +
        '<span class="key-tag">异常定位</span>检测到 <strong>14:00–14:50</strong> 实际功率较预测出现剧烈下跌：<br>' +
        '• 跌幅峰值约 <strong>60%</strong>（实际 9.6 MW vs 预测 24 MW）<br>' +
        '• 异常持续 <strong>50 分钟</strong><br>' +
        '• 估算电量损失约 <strong>' + anomalyLoss.toFixed(2) + ' MWh</strong><br><br>' +
        '<span class="key-tag">归因判断</span>结合多维数据交叉验证：<br>' +
        '① 环境温度 25°C，组件温度无异常 → <strong>排除温度降额</strong><br>' +
        '② 逆变器无告警，MPPT 跟踪正常 → <strong>排除设备故障</strong><br>' +
        '③ POA 辐照度从 920 W/m² 骤降至 360 W/m²，且邻近 4 号、6 号子阵同步出现波动 → <strong>判定为云层遮挡（积云过境）</strong><br>' +
        '④ 卫星云图显示 13:55 西北方向有积云团向电站方向移动，与异常时间窗高度吻合<br><br>' +
        '<strong>结论：本次功率下跌为短时积云遮挡导致，非设备故障，无需现场处置。</strong>'
      );
    }

    // ----- 偏差原因 -----
    if (q.includes('偏差') || q.includes('原因')) {
      return (
        '<strong>🔍 预测偏差归因分析</strong><br><br>' +
        '今日 24h 预测精度 <strong>92.4%</strong>，主要偏差来源：<br><br>' +
        '<span class="key-tag">主因 70%</span><strong>14:00 云层遮挡</strong><br>' +
        '气象预报为"晴"，但 13:55 出现局部积云团过境，数值天气预报无法捕捉这种小尺度云团，导致 50 分钟内预测偏差超阈值。<br><br>' +
        '<span class="key-tag">次因 20%</span><strong>早晨启动延迟</strong><br>' +
        '06:30–07:30 实际功率较预测低 8%，疑似露水/低温导致组件启动延迟，属于正常物理现象。<br><br>' +
        '<span class="key-tag">其他 10%</span><strong>测量噪声 + 微小辐照波动</strong><br><br>' +
        '<strong>建议：</strong>引入卫星云图实时识别 + 短时云团追踪算法，可将类似事件的预测精度提升至 96% 以上。'
      );
    }

    // ----- 处置建议 -----
    if (q.includes('建议') || q.includes('处置') || q.includes('怎么办') || q.includes('如何')) {
      return (
        '<strong>💡 智能处置建议</strong><br><br>' +
        '<span class="key-tag">P0 立即</span><strong>无需现场处置</strong><br>' +
        '14:00 异常已确认为云层遮挡（自然现象），云层已于 14:50 散去，功率已恢复正常水平。<br><br>' +
        '<span class="key-tag">P1 今日</span><strong>向电网调度上报偏差说明</strong><br>' +
        '建议在 18:00 日报中附上卫星云图佐证，避免被纳入预测偏差考核。预计可减少考核罚款约 <strong>3,200 元</strong>。<br><br>' +
        '<span class="key-tag">P2 本周</span><strong>优化预测模型</strong><br>' +
        '• 接入风云四号高频卫星云图（5 分钟刷新）<br>' +
        '• 训练云团移动追踪模型，提前 30 分钟预警<br>' +
        '• 引入 LSTM + Transformer 短时预测网络<br><br>' +
        '<span class="key-tag">P3 长期</span><strong>储能联动调度</strong><br>' +
        '在云团遮挡可预测的场景下，储能系统可在事件前 10 分钟充电、事件期间放电，平滑电网申报曲线，预计每年可减少考核损失约 <strong>15 万元</strong>。'
      );
    }

    // ----- 默认回复 -----
    return (
      '我可以帮您分析以下内容：<br><br>' +
      '• <strong>发电异常分析</strong> — 自动识别功率下跌、归因故障类型<br>' +
      '• <strong>预测偏差解释</strong> — 解析气象、设备、运营三类偏差来源<br>' +
      '• <strong>运维处置建议</strong> — 给出分级派工方案与 ROI 测算<br>' +
      '• <strong>组件健康诊断</strong> — 定位低效子阵、组串、组件<br><br>' +
      '请点击下方快捷指令，或直接输入您的问题。'
    );
  }

  function sendMessage(text) {
    if (!text || !text.trim()) return;
    appendMessage('user', text);
    chatInput.value = '';
    chatSend.disabled = true;
    appendTyping();

    setTimeout(function () {
      removeTyping();
      var reply = generateAIResponse(text);
      appendMessage('bot', reply);
      chatSend.disabled = false;
    }, 900 + Math.random() * 600);
  }

  chatSend.addEventListener('click', function () {
    sendMessage(chatInput.value);
  });

  chatInput.addEventListener('keypress', function (e) {
    if (e.key === 'Enter') sendMessage(chatInput.value);
  });

  quickPrompts.forEach(function (btn) {
    btn.addEventListener('click', function () {
      sendMessage(btn.getAttribute('data-prompt'));
    });
  });

  // ===== 模拟实时功率小幅波动 =====
  setInterval(function () {
    var data = window.SolarPulseData;
    if (!data) return;
    // 微小随机波动，让数据看起来"活"起来
    var idx = -1;
    for (var i = data.actual.length - 1; i >= 0; i--) {
      if (data.actual[i][1] != null) { idx = i; break; }
    }
    if (idx >= 0) {
      var base = data.predicted[idx][1];
      var noise = (Math.random() - 0.5) * 0.3;
      var newVal = Math.max(0, base + noise);
      var el = document.getElementById('m-power');
      if (el) {
        el.innerHTML = newVal.toFixed(2) + '<span class="metric-unit">MW</span>';
      }
    }
  }, 2000);
})();
