// Supplier analytics: top products, top buyers, orders by status and
// monthly sales. Data comes from GET /api/admin/analytics (supplier
// only). Charts are plain CSS bars — no chart library is added — so
// the page stays light and works without any extra dependency.
import { useEffect, useState } from "react";
import api, { apiErrorMessage } from "../../api/client";
import { formatMoney } from "../../utils/money";

function BarList({ items, valueKey, labelKey, max }) {
  const top = max || Math.max(1, ...items.map((item) => item[valueKey]));
  return (
    <ul className="bar-list">
      {items.map((item) => (
        <li key={item[labelKey]}>
          <span className="bar-label">{item[labelKey]}</span>
          <span
            className="bar-track"
            role="img"
            aria-label={`${item[labelKey]}: ${item[valueKey]}`}
          >
            <span
              className="bar-fill"
              style={{ width: `${Math.max(2, (item[valueKey] / top) * 100)}%` }}
            />
          </span>
          <strong>{item[valueKey]}</strong>
        </li>
      ))}
    </ul>
  );
}

export default function Analytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/admin/analytics")
      .then((res) => setData(res.data))
      .catch((err) => setError(apiErrorMessage(err, "Failed to load analytics")))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p>Loading analytics...</p>;
  if (error) return <p className="error">{error}</p>;
  if (!data) return null;

  const maxMonthly = Math.max(1, ...data.monthlySales.map((row) => row.total));

  return (
    <div>
      <h1>Analytics</h1>
      <p className="muted">
        Sales figures from non-cancelled orders. Top products are ranked
        by packs sold; top buyers by total spent.
      </p>

      <div className="stat-grid">
        <div className="stat-card">
          <strong>{formatMoney(data.totalSales)}</strong>
          <span>Total sales</span>
        </div>
        <div className="stat-card">
          <strong>{data.orderCount}</strong>
          <span>Orders (non-cancelled)</span>
        </div>
      </div>

      <h2>Orders by status</h2>
      {data.ordersByStatus.length === 0 ? (
        <p>No orders yet.</p>
      ) : (
        <BarList
          items={data.ordersByStatus}
          valueKey="count"
          labelKey="status"
        />
      )}

      <h2>Top products (packs sold)</h2>
      {data.topProducts.length === 0 ? (
        <p>No sales yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Product</th>
              <th>Packs sold</th>
              <th>Revenue</th>
            </tr>
          </thead>
          <tbody>
            {data.topProducts.map((product) => (
              <tr key={product.productId}>
                <td>{product.name}</td>
                <td>{product.packsSold}</td>
                <td>{formatMoney(product.revenue)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Top buyers (total spent)</h2>
      {data.topBuyers.length === 0 ? (
        <p>No sales yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Buyer</th>
              <th>Orders</th>
              <th>Total spent</th>
            </tr>
          </thead>
          <tbody>
            {data.topBuyers.map((buyer) => (
              <tr key={buyer.buyerId}>
                <td>{buyer.name}</td>
                <td>{buyer.orderCount}</td>
                <td>{formatMoney(buyer.totalSpent)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Monthly sales (last 6 months)</h2>
      {data.monthlySales.length === 0 ? (
        <p>No sales in the last 6 months.</p>
      ) : (
        <ul className="bar-list">
          {data.monthlySales.map((row) => (
            <li key={row.month}>
              <span className="bar-label">{row.month}</span>
              <span
                className="bar-track"
                role="img"
                aria-label={`${row.month}: ${formatMoney(row.total)} from ${row.count} orders`}
              >
                <span
                  className="bar-fill"
                  style={{
                    width: `${Math.max(2, (row.total / maxMonthly) * 100)}%`,
                  }}
                />
              </span>
              <strong>
                {formatMoney(row.total)} ({row.count} orders)
              </strong>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
