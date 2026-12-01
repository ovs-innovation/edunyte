import { useState } from "react";
import InjectableSvg from "../../../hooks/InjectableSvg";
import { Link } from "react-router-dom";
import BtnArrow from "../../../svg/BtnArrow";
import VideoPopup from "../../../modals/VideoPopup";
import { usePriceFormatter } from "../../../hooks/usePriceFormatter";

interface SidebarProps {
   introVideoUrl?: string;
   courseImage?: string;
}

const Sidebar = ({ introVideoUrl, courseImage }: SidebarProps) => {
   const { formatPriceWithConversion } = usePriceFormatter();

   const [isVideoOpen, setIsVideoOpen] = useState(false);

   const getYouTubeVideoId = (url?: string) => {
      if (!url) return null;
      const match = url.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([\w-]{11})/);
      return match ? match[1] : null;
   };

   const ytId = getYouTubeVideoId(introVideoUrl) || "Ml4XCF-JS0k";
   const isDirectVideo = introVideoUrl && !getYouTubeVideoId(introVideoUrl);

   return (
      <>
         <div className="col-xl-3 col-lg-4">
            <div className="courses__details-sidebar">
               <div className="courses__details-video position-relative">
                  <img src={courseImage || "/assets/img/courses/course_thumb02.jpg"} alt="img" />
                  <a onClick={() => setIsVideoOpen(true)} style={{ cursor: "pointer" }} className="popup-video"><i className="fas fa-play"></i></a>
               </div>
               <div className="courses__cost-wrap">
                  <span>This Course Fee:</span>
                  <h2 className="title">{formatPriceWithConversion(18, 'USD')} <del>{formatPriceWithConversion(32, 'USD')}</del></h2>
               </div>
               <div className="courses__information-wrap">
                  <h5 className="title">Course includes:</h5>
                  <ul className="list-wrap">
                     <li>
                        <InjectableSvg src="/assets/img/icons/course_icon01.svg" alt="img" className="injectable" />
                        Level
                        <span>Expert</span>
                     </li>
                     <li>
                        <InjectableSvg src="/assets/img/icons/course_icon02.svg" alt="img" className="injectable" />
                        Duration
                        <span>11h 20m</span>
                     </li>
                     <li>
                        <InjectableSvg src="/assets/img/icons/course_icon03.svg" alt="img" className="injectable" />
                        Lessons
                        <span>12</span>
                     </li>
                     <li>
                        <InjectableSvg src="/assets/img/icons/course_icon04.svg" alt="img" className="injectable" />
                        Quizzes
                        <span>145</span>
                     </li>
                     <li>
                        <InjectableSvg src="/assets/img/icons/course_icon05.svg" alt="img" className="injectable" />
                        Certifications
                        <span>Yes</span>
                     </li>
                     <li>
                        <InjectableSvg src="/assets/img/icons/course_icon06.svg" alt="img" className="injectable" />
                        Graduation
                        <span>25K</span>
                     </li>
                  </ul>
               </div>
               <div className="courses__payment">
                  <h5 className="title">Secure Payment:</h5>
                  <img src="/assets/img/others/payment.png" alt="img" />
               </div>
               <div className="courses__details-social">
                  <h5 className="title">Share this course:</h5>
                  <ul className="list-wrap">
                     <li><Link to="#"><i className="fab fa-facebook-f"></i></Link></li>
                     <li><Link to="#"><i className="fab fa-twitter"></i></Link></li>
                     <li><Link to="#"><i className="fab fa-whatsapp"></i></Link></li>
                     <li><Link to="#"><i className="fab fa-instagram"></i></Link></li>
                     <li><Link to="#"><i className="fab fa-youtube"></i></Link></li>
                  </ul>
               </div>
               <div className="courses__details-enroll">
                  <div className="tg-button-wrap">
                     <Link to="/courses" className="btn btn-two arrow-btn">
                        See All Instructors<BtnArrow />
                     </Link>
                  </div>
               </div>
            </div>
         </div>
         {isDirectVideo ? (
            isVideoOpen && (
               <div
                  className="modal fade show"
                  style={{ display: "block", backgroundColor: "rgba(0,0,0,0.85)", zIndex: 99999 }}
                  onClick={() => setIsVideoOpen(false)}
               >
                  <div className="modal-dialog modal-dialog-centered modal-lg" onClick={(e) => e.stopPropagation()}>
                     <div className="modal-content overflow-hidden border-0 bg-black rounded-4">
                        <div className="modal-header border-0 pb-0 justify-content-end p-3">
                           <button
                              type="button"
                              className="btn-close btn-close-white"
                              onClick={() => setIsVideoOpen(false)}
                           ></button>
                        </div>
                        <div className="modal-body p-0">
                           <video
                              src={introVideoUrl}
                              controls
                              autoPlay
                              playsInline
                              style={{ width: "100%", maxHeight: "75vh", display: "block" }}
                           />
                        </div>
                     </div>
                  </div>
               </div>
            )
         ) : (
            <VideoPopup
               isVideoOpen={isVideoOpen}
               setIsVideoOpen={setIsVideoOpen}
               videoId={ytId}
            />
         )}
      </>
   )
}

export default Sidebar
