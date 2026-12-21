import { useLocation } from "react-router-dom";
import axios from "axios";
import { useContext, useEffect, useState } from "react";
import { StoreContext } from "../../Context/StoreContext";
import ReviewCards from "./ReviewCards";

export default function PublicFeedback() {
  const { key } = useLocation();
  useEffect(() => { setPage(1); }, [key]);
  const { url } = useContext(StoreContext);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    axios.get(`${url}/api/feedback/feed`, { params: { page }, signal: controller.signal, timeout: 8000 })
      .then(({ data }) => {
        if (!data.success) throw new Error("Could not load feedback");
        if (!controller.signal.aborted) setResult({ page, ...data });
      }).catch(() => {
        if (!controller.signal.aborted) setResult({ page, error: true });
      });
    return () => controller.abort();
  }, [url, page, key]);

  const current = result?.page === page ? result : null;
  const messages = current?.data?.map((item) => ({ ...item, userName:item.publicName, comment: item.message }));
  return (
    <section className="public-reviews">
      <h1>Customer feedback</h1>
      <a href="#feedback">Share your experience</a>
      {!current && <p role="status">Loading feedback…</p>}
      {current?.error && <p role="status">Could not load feedback. Refresh the page to try again.</p>}
      {messages?.length === 0 && <p>No published feedback yet.</p>}
      {messages?.length > 0 && <ReviewCards reviews={messages} apiUrl={url} />}
      {(page > 1 || current?.more) && (
        <nav className="public-reviews-pagination" aria-label="Feedback pages">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span>Page {page}</span>
          <button type="button" disabled={!current?.more} onClick={() => setPage(page + 1)}>Next</button>
        </nav>
      )}
    </section>
  );
}
