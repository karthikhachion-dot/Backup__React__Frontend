import { API_BASE_URL } from "../../../../config/api";
import React, { useEffect, useState } from 'react';
import '../../Home.css';
import { Link } from 'react-router-dom';
const TrendingCourseNames = () => {
  const [courses, setCourses] = useState([]);
  useEffect(() => {
    const fetchTrendingCourses = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/trendingcourse`);
        const data = await response.json();
        // Filter courses with status true
        const activeCourses = data.filter(course => course.status === true);
        setCourses(activeCourses);
      } catch (error) {
        console.error('Error fetching trending courses:', error);
      }
    };
    fetchTrendingCourses();
  }, []);
  // Same slug format this component always navigated to — unchanged, only
  // now rendered as a real <a href> instead of a p+onClick so crawlers can
  // follow it.
  const getCourseUrl = courseName => `/courses/${courseName.toLowerCase().replace(/\s+/g, '-')}`;
  return <>
      <div className='trending-data'>
        <h2 className='trending-title'>Trending Topics</h2>
      <div className="trending-content container">
            {courses.length > 0 ? courses.map((course, index) => <React.Fragment key={course.trendingcourse_id}>
                      <Link to={getCourseUrl(course.course_name)} className='trending-courses' style={{
            textDecoration: 'none'
          }}>
                        {course.course_name}
                      </Link>
                    </React.Fragment>) : <p>No active courses available.</p>}
      </div>
      </div>
    </>;
};
export default TrendingCourseNames;