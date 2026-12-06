// Buyer approval list (supplier only).
// GET /api/admin/buyers?status=pending|approved|rejected|all, then
// POST /api/admin/buyers/:id/approve or /reject. A buyer can only see
// wholesale prices and place orders after approval.
import { useCallback, useEffect, useState } from "react";
import api, { apiErrorMessage } from "../../api/client";

const STATUSES = ["pending", "approved", "rejected", "all"];

export default function Buyers() {
  const [status, setStatus] = useState("pending");
  const [buyers, setBuyers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState(null);

  const loadBuyers = useCallback(() => {
    setLoading(true);
    setError("");
    api
      .get(`/admin/buyers?status=${status}`)
      .then((res) => setBuyers(Array.isArray(res.data) ? res.data : []))
      .catch((err) => setError(apiErrorMessage(err, "Failed to load buyers")))
      .finally(() => setLoading(false));
  }, [status]);

  useEffect(() => {
    loadBuyers();
  }, [loadBuyers]);

  async function handleDecision(buyer, action) {
    setError("");
    setNotice("");
    setBusyId(buyer._id);
    try {
      await api.post(`/admin/buyers/${buyer._id}/${action}`);
      setNotice(
        `${buyer.businessName || buyer.name} has been ${action === "approve" ? "approved" : "rejected"}.`
      );
      loadBuyers();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not update this buyer"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <h1>Buyer approvals</h1>
      <p className="muted">
        New business accounts wait here until you approve them. Approved
        buyers can see wholesale prices and place orders.
      </p>

      <div className="filter-row">
        <label>
          Show
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUSES.map((value) => (
              <option key={value} value={value}>
                {value === "all" ? "All buyers" : value}
              </option>
            ))}
          </select>
        </label>
      </div>

      {loading && <p>Loading buyers...</p>}
      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      {!loading && !error && buyers.length === 0 && (
        <p>No buyers with this status.</p>
      )}

      {!loading && buyers.length > 0 && (
        <table className="table">
          <thead>
            <tr>
              <th>Business</th>
              <th>Contact</th>
              <th>Type</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {buyers.map((buyer) => (
              <tr key={buyer._id}>
                <td>
                  <strong>{buyer.businessName}</strong>
                  <br />
                  <span className="muted">{buyer.name}</span>
                </td>
                <td>
                  {buyer.email}
                  <br />
                  <span className="muted">{buyer.phone || "-"}</span>
                </td>
                <td>{buyer.businessType}</td>
                <td>{buyer.status}</td>
                <td>
                  {buyer.status !== "approved" && (
                    <button
                      className="button"
                      type="button"
                      disabled={busyId === buyer._id}
                      onClick={() => handleDecision(buyer, "approve")}
                    >
                      Approve
                    </button>
                  )}{" "}
                  {buyer.status !== "rejected" && (
                    <button
                      className="button button-secondary"
                      type="button"
                      disabled={busyId === buyer._id}
                      onClick={() => handleDecision(buyer, "reject")}
                    >
                      Reject
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
