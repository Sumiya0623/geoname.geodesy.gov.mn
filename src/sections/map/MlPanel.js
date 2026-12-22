import PropTypes from "prop-types";
import { useMemo, useState, useEffect, useCallback } from "react";

import {
  Box,
  Stack,
  Button,
  Dialog,
  Switch,
  Divider,
  IconButton,
  Typography,
  ToggleButton,
  FormControlLabel,
  ToggleButtonGroup,
} from "@mui/material";
import { Close as CloseIcon } from "@mui/icons-material";

import axiosInstance, { endpoints } from "src/utils/axios";
import SumTree from "src/sections/map-ml/sum-tree";
import NameGrid from "src/sections/map-ml/name-grid";

// ----------------------------------------------------------------------
// Тодруулалт → «Машин» (хэрэглэгч 2026-11-16: «map-ml гэж тусдаа хуудасгүй, тодруулалтын санд Машин/Гараар switch»).
// Шалгах шаардлагатай хэсгүүд (Recount-гүй, todo > 0) Аймаг → Сум модоор; чагт = газрын зурагт харуулах,
// нэр дээр дарах = тэр сум руу очих / идэвхтэй сум. Давхаргууд, дарж засах нь үндсэн газрын зураг (index.js) дээр.
// Хилийн цэс (nameqc_border, python -m nameqc.border): төлөв → өнгө (runs/hil/nameqc_border.sld-тэй ижил)
const BORDER_LEGEND = [
  ["ok", "#2e7d32", "Тодруулалтын сантай таарсан (≤3 км)"],
  ["ml", "#00897b", "Машин сургалтын таамагтай таарсан"],
  ["newloc", "#1565c0", "Батлагдсан нэр — шинэ байршил"],
  ["far", "#ef6c00", "Нэр таарсан, сан дахь байршил хол"],
  ["nomatch", "#c62828", "Жагсаалтаас олдоогүй нэр"],
  ["noname", "#9e9e9e", "Нэргүй (тоот, тайлбар)"],
];

// ----------------------------------------------------------------------

export default function MlPanel({ onState, onFlyTo }) {
  const [sums, setSums] = useState([]);
  const [bsums, setBsums] = useState([]); // Хилийн цэс (nameqc_border) — сумаар
  const [shown, setShown] = useState(null); // null = бүгд
  const [active, setActive] = useState("");
  const [layers, setLayers] = useState({ places: true, texts: true, syms: false, confirmed: false, lakes: true, border: true });
  const [grid, setGrid] = useState(false);
  const [proj, setProj] = useState("nameqc"); // nameqc = Машин сургалт, hydro = УСЗҮЙ-МАШИН СУРГАЛТ (тусдаа), border = Хилийн цэс (2026-12-22)

  const reload = useCallback(() => {
    axiosInstance
      .get(endpoints.ml.nameRevTags)
      .then(({ data }) => setSums(data || []))
      .catch(() => setSums([]));
    axiosInstance
      .get(endpoints.ml.borderSums)
      .then(({ data }) => setBsums(data || []))
      .catch(() => setBsums([]));
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);

  const manual = useMemo(
    () =>
      proj === "border"
        ? bsums
        : sums.filter((x) => x.todo > 0 && !x.auto && (x.project || "nameqc") === proj),
    [sums, bsums, proj],
  );
  const bcount = useMemo(() => {
    const c = { ok: 0, ml: 0, newloc: 0, far: 0, nomatch: 0, noname: 0 };
    manual.forEach((x) => Object.keys(c).forEach((k) => (c[k] += x[k] || 0)));
    return c;
  }, [manual]);
  const tags = useMemo(() => {
    if (active) return [active];
    const all = manual.map((x) => x.tag);
    return shown ? all.filter((t) => shown.has(t)) : all;
  }, [manual, shown, active]);

  useEffect(() => {
    onState({ tags, layers, reload, border: proj === "border" });
  }, [tags, layers, reload, onState, proj]);
  // самбар хаагдахад давхаргуудыг арилгана
  useEffect(() => () => onState(null), [onState]);

  const pick = (t) => {
    setActive(t);
    const s = (proj === "border" ? bsums : sums).find((x) => x.tag === t);
    const lon = s?.lon ?? s?.lon_all;
    const lat = s?.lat ?? s?.lat_all;
    if (t && lon != null) onFlyTo({ center: [lon, lat], zoom: 11 });
  };

  const sw = (k, label) => (
    <FormControlLabel
      sx={{ ml: 0 }}
      control={
        <Switch
          size="small"
          checked={layers[k]}
          onChange={(e) => setLayers((l) => ({ ...l, [k]: e.target.checked }))}
        />
      }
      label={<Typography variant="body2">{label}</Typography>}
    />
  );

  return (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0 }}>
      <Box sx={{ px: 1.5, pt: 1 }}>
        <ToggleButtonGroup
          size="small"
          exclusive
          fullWidth
          value={proj}
          onChange={(_e, v) => {
            if (!v) return;
            setProj(v);
            setActive("");
            setShown(null);
          }}
          sx={{ mb: 0.5, "& .MuiToggleButton-root": { py: 0.25, fontSize: 12 } }}
        >
          <ToggleButton value="nameqc">Машин сургалт</ToggleButton>
          <ToggleButton value="hydro">УСЗҮЙ</ToggleButton>
          <ToggleButton value="border">Хилийн цэс</ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="overline" color="text.secondary">
          {proj === "border" ? "Хилийн цэсийн цэг" : "Шалгах хэсэг"} —{" "}
          {manual.reduce((n, x) => n + x.todo, 0)} {proj === "border" ? "цэг" : "мөр"}
        </Typography>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", px: 1 }}>
        <SumTree
          sums={manual}
          checked={shown || new Set(manual.map((x) => x.tag))}
          onToggle={(ts, on) =>
            setShown((prev) => {
              const n = new Set(prev || manual.map((x) => x.tag));
              ts.forEach((t) => (on ? n.add(t) : n.delete(t)));
              return n;
            })
          }
          active={active}
          onPick={pick}
        />
      </Box>
      <Divider />
      <Stack sx={{ px: 1.5, py: 1 }} spacing={0.25}>
        {proj === "border" ? (
          <>
            {sw("border", "Хилийн цэсийн цэг")}
            {BORDER_LEGEND.map(([k, col, label]) => (
              <Stack key={k} direction="row" alignItems="center" spacing={1} sx={{ pl: 1 }}>
                <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: col, flexShrink: 0 }} />
                <Typography variant="caption" sx={{ flex: 1 }}>
                  {label}
                </Typography>
                <Typography variant="caption" fontWeight={700}>
                  {bcount[k]}
                </Typography>
              </Stack>
            ))}
          </>
        ) : (
          <>
          <Button
            variant="contained"
            size="small"
            disabled={!active}
            onClick={() => setGrid(true)}
            sx={{ mb: 0.5 }}
          >
            {active ? "▶ Нэрийг дараалан шалгах" : "Сумаа сонгоно уу (нэр дээр нь дарна)"}
          </Button>
          {sw("places", "Шинэ таамаг (улаан)")}
          {sw("texts", "Тулгаж чадаагүй бичвэр (саарал)")}
          {sw("syms", "Олсон тэмдэг")}
          {sw("confirmed", "Батлагдсан таамаг (бүдэг)")}
          {proj === "hydro" && sw("lakes", "Нуурын хил (цэнхэр)")}
          </>
        )}
        <Typography variant="caption" color="text.secondary">
          {proj === "border"
            ? "Цэг дээр дарж таамагласан нэр, тайлбарыг харна."
            : "Газрын зураг дээр цэг/бичвэр дээр дарж нэрийг засна."}
        </Typography>
      </Stack>
      <Dialog fullScreen open={grid} onClose={() => setGrid(false)}>
        <Box sx={{ position: "absolute", top: 8, right: 8, zIndex: 2 }}>
          <IconButton
            onClick={() => {
              setGrid(false);
              reload();
            }}
          >
            <CloseIcon />
          </IconButton>
        </Box>
        <Box sx={{ p: 2, overflow: "auto", height: "100%" }}>{active && <NameGrid tag={active} />}</Box>
      </Dialog>
    </Box>
  );
}
MlPanel.propTypes = { onState: PropTypes.func, onFlyTo: PropTypes.func };
