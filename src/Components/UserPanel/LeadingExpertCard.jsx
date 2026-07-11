import React from 'react';
import './Corporate.css';
import { Link } from 'react-router-dom';

const LeadingExpertCard = ({ CourseName, image, courseCategory }) => {

  const courseDetailsUrl = CourseName && courseCategory
    ? `/courses/${courseCategory.toLowerCase().replace(/\s+/g, '-')}/${CourseName.toLowerCase().replace(/\s+/g, '-')}`
    : null;

  return (
    <div className='leading-expert-card'>
      <img src={image} alt='card-img'/>
      <p className='leading-expert-card-content'>{CourseName}</p>
      {courseDetailsUrl ? (
        <Link className='view-details-corporate' to={courseDetailsUrl}>
          View Details
        </Link>
      ) : (
        <button className='view-details-corporate'>
          View Details
        </button>
      )}
    </div>
  );
};

export default LeadingExpertCard;
