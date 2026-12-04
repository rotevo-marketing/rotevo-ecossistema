import {RotevoTablerIcon} from "@/Components/RotevoTablerIcon";

export function OverviewHeading({date,greeting}:{date:string;greeting:string}){
 return <header className="rv-overview-heading">
  <p><RotevoTablerIcon name="calendar-week" size={16} stroke={1.7}/>{date}</p>
  <h2>{greeting}</h2>
 </header>;
}
