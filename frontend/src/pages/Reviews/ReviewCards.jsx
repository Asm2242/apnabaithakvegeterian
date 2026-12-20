import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import "./Reviews.css";

export default function ReviewCards({ reviews, apiUrl }) {
  return (
    <div className="public-review-grid">
      {reviews.map((review) => (
        <article className="public-review-card" key={review._id}>
          <div className="public-review-meta">
            <strong>{review.userName || "Customer"}</strong>
            <span aria-label={`${review.rating} out of 5 stars`}>★ {review.rating}/5</span>
          </div>
          {review.foodName && <Link to={`/food/${review.foodId}#reviews`}>{review.foodName}</Link>}
          {review.comment && <p>{review.comment}</p>}
          {review.hasPhoto && <img src={`${apiUrl}/api/review/${review._id}/photo`} alt="Dish photo shared by customer" loading="lazy" decoding="async" />}
          <time dateTime={review.createdAt}>{new Date(review.createdAt).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</time>
        </article>
      ))}
    </div>
  );
}

ReviewCards.propTypes = {
  reviews: PropTypes.arrayOf(PropTypes.object).isRequired,
  apiUrl: PropTypes.string.isRequired,
};
