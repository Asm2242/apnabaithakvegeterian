import axios from "axios";
import { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { StoreContext } from "../../Context/StoreContext";
import ReviewCards from "./ReviewCards";

export default function Reviews() {
  const { url } = useContext(StoreContext);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${url}/api/review/feed`, { params: { page }, signal: controller.signal, timeout: 8000 })
      .then(({ data }) => {
        if (!data.success) throw new Error();
        if (!controller.signal.aborted) setResult({ page, ...data });
      }).catch(() => {
        if (!controller.signal.aborted) setResult({ page, error: true });
      });
    return () => controller.abort();
  }, [url, page]);

  const current = result?.page === page ? result : null;
  return (
    <section className="public-reviews">
      <h1>Customer reviews</h1>
      {current?.reviews?.length > 0 && <ReviewCards reviews={current.reviews} apiUrl={url} />}
      {!current && <p role="status">Loading reviews…</p>}
      {current?.error && <p role="status">Could not load reviews. Refresh this page to try again.</p>}
      {current?.reviews?.length === 0 && <p>No reviews yet. <Link to="/menu">Explore the menu</Link></p>}
      {(page > 1 || current?.more) && (
        <nav className="public-reviews-pagination" aria-label="Reviews pages">
          <button type="button" disabled={page === 1} onClick={() => setPage((value) => value - 1)}>Previous</button>
          <span>Page {page}</span>
          <button type="button" disabled={!current?.more} onClick={() => setPage((value) => value + 1)}>Next</button>
        </nav>
      )}
    </section>
  );
}
