import React, { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import { useTheme } from '../../../packages/design-system/src/context/ThemeContext';
import { COLOR_TOKENS } from '../../../packages/design-system/src/tokens/colors';

export interface EChartsWrapperProps {
  option: echarts.EChartsOption;
  height?: number | string;
  width?: number | string;
  className?: string;
  ariaLabel?: string;
  isRTL?: boolean;
  onEvents?: Record<string, (params: any) => void>;
}

export const EChartsWrapper: React.FC<EChartsWrapperProps> = ({
  option,
  height = 280,
  width = '100%',
  className = '',
  ariaLabel = 'GCC Financial Tax Chart',
  isRTL = false,
  onEvents,
}) => {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<echarts.ECharts | null>(null);
  const { isDark } = useTheme();

  useEffect(() => {
    if (!chartRef.current) return;

    if (!chartInstance.current) {
      chartInstance.current = echarts.init(chartRef.current, isDark ? 'dark' : undefined, {
        renderer: 'canvas',
      });
    }

    const currentChart = chartInstance.current;
    const tokens = isDark ? COLOR_TOKENS.charts.dark : COLOR_TOKENS.charts.light;

    const defaultTooltip: echarts.TooltipComponentOption = {
      backgroundColor: tokens.tooltipBg,
      borderColor: tokens.tooltipBorder,
      borderWidth: 1,
      textStyle: {
        color: tokens.tooltipText,
        fontSize: 12,
        fontFamily: isRTL ? "'Noto Sans Arabic', 'JetBrains Mono', monospace" : "'Public Sans', 'JetBrains Mono', sans-serif",
      },
      padding: [10, 12],
      extraCssText: isDark
        ? 'box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55); border-radius: 6px;'
        : 'box-shadow: 0 10px 28px rgba(20, 29, 38, 0.14); border-radius: 6px;',
    };

    const optionTooltip =
      option.tooltip && !Array.isArray(option.tooltip)
        ? { ...defaultTooltip, ...option.tooltip, textStyle: { ...defaultTooltip.textStyle, ...(option.tooltip.textStyle || {}) } }
        : option.tooltip || defaultTooltip;

    // Apply centralized semantic theme styles to option
    const enhancedOption: echarts.EChartsOption = {
      backgroundColor: 'transparent',
      textStyle: {
        fontFamily: isRTL
          ? "'Noto Sans Arabic', 'Public Sans', sans-serif"
          : "'Public Sans', 'Manrope', -apple-system, BlinkMacSystemFont, sans-serif",
        color: tokens.axis,
      },
      ...option,
      tooltip: optionTooltip,
    };

    currentChart.setOption(enhancedOption, true);

    // Bind event handlers
    if (onEvents) {
      Object.entries(onEvents).forEach(([eventName, handler]) => {
        currentChart.off(eventName);
        currentChart.on(eventName, handler);
      });
    }

    const handleResize = () => {
      currentChart.resize();
    };

    const resizeObserver = new ResizeObserver(() => {
      currentChart.resize();
    });

    resizeObserver.observe(chartRef.current);
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      resizeObserver.disconnect();
    };
  }, [option, isDark, isRTL, onEvents]);

  useEffect(() => {
    return () => {
      if (chartInstance.current) {
        chartInstance.current.dispose();
        chartInstance.current = null;
      }
    };
  }, []);

  return (
    <div
      ref={chartRef}
      style={{ height, width }}
      className={`relative w-full ${className}`}
      role="img"
      aria-label={ariaLabel}
    />
  );
};
