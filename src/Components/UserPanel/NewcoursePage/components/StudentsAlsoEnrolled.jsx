import React from "react";
import { Link } from "react-router-dom";
import TrainingEvents from "../../../UserPanel/HomePage/TrainingSection/TrainingEvents";
import styles from "./StudentsAlsoEnrolled.module.css"; // Import CSS module

export default function StudentsAlsoEnrolled({ preferCategory }) {
  return (
    <section className={styles.saewrap}>
      <div className="container">

        {/* HEADER */}
        <div className={styles.saehead}>
          <h2 className={styles.textCenter}>Students Also Enrolled In</h2>
          <p className={styles.saePara}>
            Hachion offers flexible, instructor-led online training programs that let you
            learn anytime, anywhere. Our expert instructors, practical curriculum, and
            dedicated support team ensure a rewarding learning journey, helping you
            achieve your professional goals.
          </p>
        </div>

        {/* TRAINING EVENTS — same-category courses first ("Related
            Courses"), backfilled with the rest if there aren't enough */}
        <TrainingEvents
          limit={4}
          hideHeader={true}
          hideFilters={false}
          hideViewMore={false}
          preferCategory={preferCategory}
        />

        {/* ACTION ROW */}
        <div className={styles.saeActionRow}>
          <Link to="/courses" className={styles.saectabtn} style={{ textDecoration: "none", display: "inline-block" }}>
            ← Back to Courses
          </Link>
        </div>

      </div>
    </section>
  );
}