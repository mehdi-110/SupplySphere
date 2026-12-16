// Barcode / QR stock scan (supplier only) — progressive enhancement.
//
// How it works in this version:
// - If the browser supports the BarcodeDetector API, the page can use
//   the phone or laptop camera to scan a code. The scanned text is
//   treated as a product ID: print a QR code that encodes the product
//   ID (the catalogue page shows each product's ID) and scanning it
//   loads that product here.
// - If the camera or the detector is not available, type or paste the
//   product ID, or search by product name, and update the stock.
// - Products have no separate barcode field in this version, so the
//   scan does not look a code up in a barcode column. A later step can
//   add a `barcode` field to the Product model if the group wants real
//   printed barcodes.
// - No new dependency is added: the page uses getUserMedia and
//   BarcodeDetector when the browser provides them, nothing else.
import { useCallback, useEffect, useRef, useState } from "react";
import api, { apiErrorMessage } from "../../api/client";
import { formatMoney } from "../../utils/money";

export default function Scan() {
  const [products, setProducts] = useState([]);
  const [code, setCode] = useState("");
  const [product, setProduct] = useState(null);
  const [stock, setStock] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanSupported, setScanSupported] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const timerRef = useRef(null);

  const loadProducts = useCallback(() => {
    api
      .get("/products")
      .then((res) => setProducts(Array.isArray(res.data) ? res.data : []))
      .catch((err) => setError(apiErrorMessage(err, "Failed to load products")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadProducts();
    setScanSupported(
      typeof window !== "undefined" && "BarcodeDetector" in window
    );
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadProducts]);

  function stopCamera() {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setScanning(false);
  }

  function findProduct(text) {
    const query = String(text || "").trim();
    if (!query) return null;
    const byId = products.find((item) => String(item._id) === query);
    if (byId) return byId;
    return (
      products.find((item) =>
        item.name.toLowerCase().includes(query.toLowerCase())
      ) || null
    );
  }

  function selectProduct(found) {
    if (!found) {
      setError("No product matches that code. Try the product ID or name.");
      setProduct(null);
      return;
    }
    setError("");
    setProduct(found);
    setStock(found.stock);
  }

  async function startCamera() {
    setError("");
    setNotice("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setScanning(true);
      const detector = new window.BarcodeDetector({
        formats: ["qr_code", "code_128", "ean_13", "ean_8", "upc_a"],
      });
      timerRef.current = setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes.length > 0) {
            const text = codes[0].rawValue;
            setCode(text);
            selectProduct(findProduct(text));
            setNotice(`Scanned: ${text}`);
            stopCamera();
          }
        } catch {
          // A single failed frame is not an error; keep scanning.
        }
      }, 500);
    } catch {
      setError(
        "Could not open the camera. Check the browser camera permission, or type the product code below instead."
      );
    }
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!product) return;
    setError("");
    setNotice("");
    try {
      const res = await api.put(`/products/${product._id}`, {
        stock: Number(stock),
      });
      setNotice(`${res.data.name} stock is now ${res.data.stock} packs.`);
      setProduct(res.data);
      loadProducts();
    } catch (err) {
      setError(apiErrorMessage(err, "Could not update stock"));
    }
  }

  if (loading) return <p>Loading products...</p>;

  return (
    <div>
      <h1>Scan stock</h1>
      <p className="muted">
        Scan a QR code that encodes a product ID, or type a product ID or
        name. Then update the stock without typing through the whole
        product list. Products have no separate barcode field yet — see
        the note below.
      </p>

      {error && <p className="error">{error}</p>}
      {notice && <p className="notice">{notice}</p>}

      {scanSupported ? (
        <div>
          {!scanning ? (
            <button className="button" type="button" onClick={startCamera}>
              Start camera scan
            </button>
          ) : (
            <>
              <video
                ref={videoRef}
                className="scan-video"
                playsInline
                muted
                aria-label="Camera view for scanning a product code"
              />
              <p>
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={stopCamera}
                >
                  Stop camera
                </button>
              </p>
            </>
          )}
        </div>
      ) : (
        <p className="notice">
          Camera barcode scanning is not supported in this browser. Type
          the product code below instead.
        </p>
      )}

      <form
        className="form-page"
        onSubmit={(event) => {
          event.preventDefault();
          selectProduct(findProduct(code));
        }}
      >
        <label>
          Product ID or name <span className="req-star" aria-hidden="true">*</span>
          <input
            value={code}
            placeholder="Paste a product ID or type a product name"
            onChange={(e) => setCode(e.target.value)}
          />
        </label>
        <button className="button" type="submit">
          Find product
        </button>
      </form>

      <h2>Products</h2>
      <p className="muted">
        Product IDs are shown so a QR code can be printed for each one.
      </p>
      <table className="table">
        <thead>
          <tr>
            <th>Product</th>
            <th>Product ID</th>
            <th>Stock</th>
            <th>Price per pack</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {products.map((item) => (
            <tr key={item._id}>
              <td>{item.name}</td>
              <td>
                <code>{item._id}</code>
              </td>
              <td>{item.stock}</td>
              <td>{formatMoney(item.pricePerPack)}</td>
              <td>
                <button
                  className="button button-link"
                  type="button"
                  onClick={() => {
                    setCode(item._id);
                    selectProduct(item);
                  }}
                >
                  Select
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {product && (
        <form className="form-page" onSubmit={handleSave}>
          <h2>Update stock: {product.name}</h2>
          <label>
            Stock (packs) <span className="req-star" aria-hidden="true">*</span>
            <input
              type="number"
              min="0"
              required
              value={stock}
              onChange={(e) => setStock(e.target.value)}
            />
          </label>
          <button className="button" type="submit">
            Save stock
          </button>
        </form>
      )}
    </div>
  );
}
