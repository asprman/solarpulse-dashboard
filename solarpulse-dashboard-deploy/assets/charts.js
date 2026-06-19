// SolarPulse Dashboard - Charts (ECharts)
// 发电预测曲线 vs. 实际曲线对比图

(function () {
  var style = getComputedStyle(document.documentElement);
  var accent = style.getPropertyValue('--accent').trim();
  var accent2 = style.getPropertyValue('--accent2').trim();
  var ink = style.getPropertyValue('--ink').trim();
  var muted = style.getPropertyValue('--muted').trim();
  var rule = style.getPropertyValue('--rule').trim();
  var bg2 = style.getPropertyValue('--bg2').trim();
  var danger = style.getPropertyValue('--danger').trim();

  // ===== 物理模型生成预测功率曲线 =====
  // 基于太阳高度角的简化模型：日出 06:00，日落 19:00，正午 12:30 峰值
  // 装机容量 27.5 MWp，理想晴天峰值约 24 MW（PR=0.87）
  function generatePredictedCurve() {
    var data = [];
    var capacity = 27.5;
    var prIdeal = 0.87;
    var sunrise = 6;
    var sunset = 19;
    var noon = 12.5;

    for (var t = 0; t < 24; t += 5 / 60) {
      var time = t;
      var hh = Math.floor(time);
      var mm = Math.round((time - hh) * 60);
      var label = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');

      var power = 0;
      if (time > sunrise && time < sunset) {
        // 正弦曲线模拟太阳高度角
        var phase = (time - sunrise) / (sunset - sunrise);
        var sinFactor = Math.sin(phase * Math.PI);
        power = capacity * prIdeal * Math.pow(sinFactor, 1.2);
        // 早晚 IAM 修正
        if (time < 8 || time > 17) power *= 0.85;
      }
      data.push([label, +power.toFixed(2)]);
    }
    return data;
  }

  // ===== 实际功率曲线（含 14:00 云层遮挡剧烈下跌） =====
  function generateActualCurve(predicted) {
    var data = [];
    // 当前时间：假设为 17:30，过此时间为 null（未来时段）
    var nowHour = 17.5;

    for (var i = 0; i < predicted.length; i++) {
      var label = predicted[i][0];
      var pPred = predicted[i][1];
      var hh = parseInt(label.split(':')[0], 10);
      var mm = parseInt(label.split(':')[1], 10);
      var t = hh + mm / 60;

      if (t > nowHour) {
        data.push([label, null]);
        continue;
      }

      var noise = (Math.random() - 0.5) * 0.4;
      var actual = pPred + noise;

      // 14:00 - 14:50 模拟云层遮挡导致功率剧烈下跌
      if (t >= 14.0 && t <= 14.83) {
        var cloudPhase = (t - 14.0) / 0.83;
        // 三段式：快速跌落 → 谷底 → 部分恢复
        var dropFactor;
        if (cloudPhase < 0.3) {
          dropFactor = 1 - cloudPhase * 2.0; // 快速跌至 40%
        } else if (cloudPhase < 0.7) {
          dropFactor = 0.4 + (Math.random() - 0.5) * 0.1; // 谷底波动
        } else {
          dropFactor = 0.4 + (cloudPhase - 0.7) * 1.5; // 缓慢恢复
        }
        actual = pPred * Math.max(0.35, Math.min(1, dropFactor));
      }

      // 早晨小幅低于预测（露水/低温启动延迟）
      if (t < 7.5 && t > 6) {
        actual *= 0.92;
      }

      data.push([label, +Math.max(0, actual).toFixed(2)]);
    }
    return data;
  }

  var predictedData = generatePredictedCurve();
  var actualData = generateActualCurve(predictedData);

  // 暴露给 app.js 用于 metrics 计算和 AI 分析
  window.SolarPulseData = {
    predicted: predictedData,
    actual: actualData,
    capacity: 27.5,
    nowHour: 17.5,
    anomaly: {
      startTime: '14:00',
      endTime: '14:50',
      maxDropPct: 60,
      durationMin: 50
    }
  };

  // ===== ECharts 初始化 =====
  var chart = echarts.init(document.getElementById('chart-power'), null, {
    renderer: 'canvas'
  });

  var option = {
    animation: true,
    animationDuration: 800,
    backgroundColor: 'transparent',
    grid: {
      top: 30,
      left: 50,
      right: 30,
      bottom: 50
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(17, 32, 61, 0.95)',
      borderColor: rule,
      textStyle: { color: ink, fontSize: 12 },
      appendToBody: true,
      formatter: function (params) {
        var time = params[0].axisValueLabel;
        var pPred = '--', pAct = '--', dev = '--';
        params.forEach(function (p) {
          if (p.seriesName === 'Predicted Power' && p.value[1] != null) {
            pPred = p.value[1].toFixed(2) + ' MW';
          }
          if (p.seriesName === 'Actual Power' && p.value[1] != null) {
            pAct = p.value[1].toFixed(2) + ' MW';
          }
        });
        if (params[0].value[1] != null && params[1] && params[1].value[1] != null) {
          var pp = params[0].value[1];
          var pa = params[1].value[1];
          if (pp > 0.1) {
            var d = ((pa - pp) / pp * 100);
            var color = Math.abs(d) > 15 ? danger : (d >= 0 ? accent2 : muted);
            dev = '<span style="color:' + color + '">' + (d >= 0 ? '+' : '') + d.toFixed(1) + '%</span>';
          }
        }
        return '<div style="font-weight:600;margin-bottom:4px">' + time + '</div>' +
          '<div style="color:' + accent + '">● 预测: ' + pPred + '</div>' +
          '<div style="color:' + accent2 + '">● 实际: ' + pAct + '</div>' +
          '<div style="margin-top:4px;color:' + muted + ';font-size:11px">偏差: ' + dev + '</div>';
      }
    },
    xAxis: {
      type: 'category',
      data: predictedData.map(function (d) { return d[0]; }),
      axisLine: { lineStyle: { color: rule } },
      axisLabel: {
        color: muted,
        fontSize: 11,
        interval: 35,
        formatter: function (val) {
          return val.endsWith(':00') ? val : '';
        }
      },
      axisTick: { show: false },
      splitLine: { show: false }
    },
    yAxis: {
      type: 'value',
      name: 'Power (MW)',
      nameTextStyle: { color: muted, fontSize: 11, padding: [0, 0, 0, -30] },
      max: 28,
      min: 0,
      axisLine: { show: false },
      axisLabel: { color: muted, fontSize: 11 },
      splitLine: {
        lineStyle: { color: rule, type: 'dashed', opacity: 0.5 }
      }
    },
    series: [
      {
        name: 'Predicted Power',
        type: 'line',
        data: predictedData,
        smooth: true,
        symbol: 'none',
        lineStyle: {
          color: accent,
          width: 2,
          type: 'dashed'
        },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: accent + '40' },
              { offset: 1, color: accent + '00' }
            ]
          }
        }
      },
      {
        name: 'Actual Power',
        type: 'line',
        data: actualData,
        smooth: true,
        symbol: 'none',
        lineStyle: {
          color: accent2,
          width: 2.5,
          shadowColor: accent2,
          shadowBlur: 8
        },
        markArea: {
          silent: true,
          itemStyle: {
            color: 'rgba(255, 77, 109, 0.18)',
            borderColor: danger,
            borderWidth: 1,
            borderType: 'dashed'
          },
          label: {
            show: true,
            position: 'top',
            color: danger,
            fontSize: 11,
            fontWeight: 600,
            formatter: '⚠ 云层遮挡异常'
          },
          data: [
            [
              { name: '云层遮挡', xAxis: '14:00' },
              { xAxis: '14:50' }
            ]
          ]
        },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: {
            color: accent,
            type: 'solid',
            width: 1.5,
            opacity: 0.6
          },
          label: {
            color: accent,
            fontSize: 10,
            formatter: 'NOW'
          },
          data: [{ xAxis: '17:30' }]
        }
      }
    ]
  };

  chart.setOption(option);
  window.addEventListener('resize', function () { chart.resize(); });
})();
