export function CalendarLinks({ id, name, start, end, place }: { id: string; name: string; start: string; end: string; place: string }) {
  const z = (s: string) => s.replace(/[-:]|\.\d{3}/g, "");
  const g = `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: "TEMPLATE", text: `${name} at Cavora`, dates: `${z(start)}/${z(end)}`, location: place })}`;
  return <div className="row"><a className="btn light" href={`/api/bookings/${id}/calendar`}>Add to phone calendar</a><a className="btn ghost" href={g} target="_blank" rel="noreferrer">Google Calendar</a></div>;
}
