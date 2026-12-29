/** %NAMES are filled in by GPSLogger on the phone, so they must not be encoded. */
export const gpsLoggerUrl = (origin: string, busId: string, deviceKey: string) =>
  `${origin}/gps?lat=%LAT&lng=%LON&speed=%SPD&dir=%DIR&acc=%ACC&batt=%BATT&time=%TIME&bus=${busId}&key=${deviceKey}`;
