import {
  faArrowLeft, faArrowRotateLeft, faArrowUp, faArrowUpRightFromSquare,
  faBarsStaggered, faBookOpen, faBookOpenReader, faBookmark, faBook,
  faCheck, faChevronRight, faCircleQuestion, faComment, faCopy, faFileLines,
  faFlag, faGear, faGraduationCap, faLanguage, faMagnifyingGlass, faSpinner,
  faClapperboard, faVolumeHigh, faSquarePen, faThumbsUp, faTrashCan, faXmark, faShieldHalved,
} from '@fortawesome/free-solid-svg-icons';

type Glyph = typeof faBookOpen;
type IconProps = { size?: number; className?: string };

function icon({ icon: [width, height, , , path] }: Glyph) {
  return function Icon({ size = 18, className }: IconProps) {
    return <svg aria-hidden="true" focusable="false" className={className}
      viewBox={`0 0 ${width} ${height}`} width={size} height={size} fill="currentColor">
      {Array.isArray(path) ? path.map((d, i) => <path key={i} d={d}/>) : <path d={path}/>}
    </svg>;
  };
}

export const BookOpen = icon(faBookOpen);
export const BookOpenText = icon(faBookOpenReader);
export const SquarePen = icon(faSquarePen);
export const PanelLeft = icon(faBarsStaggered);
export const Languages = icon(faLanguage);
export const CircleHelp = icon(faCircleQuestion);
export const ArrowUp = icon(faArrowUp);
export const ArrowUpRight = icon(faArrowUpRightFromSquare);
export const ChevronRight = icon(faChevronRight);
export const MessageSquare = icon(faComment);
export const Bookmark = icon(faBookmark);
export const Settings = icon(faGear);
export const X = icon(faXmark);
export const Search = icon(faMagnifyingGlass);
export const Check = icon(faCheck);
export const Copy = icon(faCopy);
export const ThumbsUp = icon(faThumbsUp);
export const Flag = icon(faFlag);
export const ExternalLink = icon(faArrowUpRightFromSquare);
export const Loader2 = icon(faSpinner);
export const RotateCcw = icon(faArrowRotateLeft);
export const Trash2 = icon(faTrashCan);
export const PanelRightClose = icon(faXmark);
export const Library = icon(faBook);
export const FileText = icon(faFileLines);
export const ArrowLeft = icon(faArrowLeft);
export const ShieldCheck = icon(faShieldHalved);
export const GraduationCap = icon(faGraduationCap);

export const VolumeHigh = icon(faVolumeHigh);
export const Clapperboard = icon(faClapperboard);
