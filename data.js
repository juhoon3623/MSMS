const routes = [
  { id: "A", path: [[52, 144], [104, 77], [292, 77], [350, 142]] },
  {
    id: "B",
    path: [[52, 144], [104, 203], [180, 203]],
    unsurveyed: [[180, 203], [266, 203]],
    surveyedEnd: [[266, 203], [292, 203], [350, 142]],
  },
];

// 좌표는 400 × 280 예시 지도를 기준으로 합니다.
const measurements = [
  { id: "A1", route: "A", x: 150, y: 77, width: 95, curb: null, photo: "", date: "" },
  { id: "A2", route: "A", x: 270, y: 77, width: 120, curb: 3, photo: "", date: "" },
  { id: "B1", route: "B", x: 128, y: 203, width: 110, curb: 5, photo: "", date: "" },
  { id: "A3", route: "A", x: 78, y: 111, width: 105, curb: 2, photo: "", date: "" },
  { id: "B2", route: "B", x: 313, y: 181, width: 125, curb: 2, photo: "", date: "" },
];
