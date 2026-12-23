import { Line } from 'react-chartjs-2';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend
);

// Colores de siempre (los mismos #10B981, #EF4444 y #6B7280 en RGB). El diseño
// nuevo pasa los suyos por `colores` (lib/diseno.js): el canvas no lee CSS.
const COLORES_DE_SIEMPRE = { entrada: '16, 185, 129', salida: '239, 68, 68', generico: '107, 114, 128' };

// Textos según el modo. Con `montosPagados` las cifras son pagos (por fecha de pago),
// no transacciones: se nombran como en el resto del diseño nuevo para no confundir.
const TEXTOS = {
  registrado: { entradas: 'Entradas', salidas: 'Salidas', balance: 'Balance', titulo: 'Tendencias Mensuales' },
  pagos: {
    entradas: 'Pagos recibidos',
    salidas: 'Pagos realizados',
    balance: 'Saldo de pagos',
    titulo: 'Tendencias mensuales de pagos',
  },
};

const MonthlyTrendsChart = ({ data, colores = COLORES_DE_SIEMPRE, montosPagados = false }) => {
  const t = montosPagados ? TEXTOS.pagos : TEXTOS.registrado;
  const chartData = {
    labels: data.map(item => item.month),
    datasets: [
      {
        label: t.entradas,
        data: data.map(item => item.entradas),
        borderColor: `rgb(${colores.entrada})`, // Verde
        backgroundColor: `rgba(${colores.entrada}, 0.1)`,
        tension: 0.1,
      },
      {
        label: t.salidas,
        data: data.map(item => item.salidas),
        borderColor: `rgb(${colores.salida})`, // Rojo
        backgroundColor: `rgba(${colores.salida}, 0.1)`,
        tension: 0.1,
      },
      {
        label: t.balance,
        data: data.map(item => item.balance),
        borderColor: `rgb(${colores.generico})`, // Gris
        backgroundColor: `rgba(${colores.generico}, 0.1)`,
        tension: 0.1,
      }
    ],
  };

  const options = {
    responsive: true,
    plugins: {
      legend: {
        position: 'top',
      },
      title: {
        display: true,
        text: t.titulo,
      },
    },
    scales: {
      y: {
        beginAtZero: true,
        ticks: {
          callback: function(value) {
            return '$' + value.toLocaleString('es-MX');
          }
        }
      }
    },
    interaction: {
      intersect: false,
    },
  };

  return (
    <div className="bg-background rounded-lg border border-border p-6">
      <Line data={chartData} options={options} />
    </div>
  );
};

export default MonthlyTrendsChart;