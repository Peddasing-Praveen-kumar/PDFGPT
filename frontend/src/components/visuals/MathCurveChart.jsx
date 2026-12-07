import React from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export default function MathCurveChart({ diagramSpec = {} }) {
  const pts = Array.isArray(diagramSpec.points) ? diagramSpec.points : [];
  return (
    <div className="omega-math-chart" style={{ width: '100%', height: 220 }} data-testid="visual-math-graph">
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={pts} margin={{ top: 10, right: 16, left: 0, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
          <XAxis dataKey="x" name={diagramSpec.x_label || 'x'} />
          <YAxis />
          <Tooltip />
          <Legend />
          <Line
            type="monotone"
            dataKey="y"
            name={diagramSpec.series_a || 'Series A'}
            stroke="#315E47"
            strokeWidth={2.4}
            dot={{ r: 3 }}
          />
          {pts.some((p) => typeof p.baseline === 'number') && (
            <Line
              type="monotone"
              dataKey="baseline"
              name={diagramSpec.series_b || 'Baseline'}
              stroke="#B6B0D8"
              strokeDasharray="4 4"
              strokeWidth={2}
            />
          )}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
