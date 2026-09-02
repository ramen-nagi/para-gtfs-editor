(function () {
  let e = document.createElement(`link`).relList;
  if (e && e.supports && e.supports(`modulepreload`)) return;
  for (let e of document.querySelectorAll(`link[rel="modulepreload"]`)) n(e);
  new MutationObserver((e) => {
    for (let t of e)
      if (t.type === `childList`)
        for (let e of t.addedNodes)
          e.tagName === `LINK` && e.rel === `modulepreload` && n(e);
  }).observe(document, { childList: !0, subtree: !0 });
  function t(e) {
    let t = {};
    return (
      e.integrity && (t.integrity = e.integrity),
      e.referrerPolicy && (t.referrerPolicy = e.referrerPolicy),
      e.crossOrigin === `use-credentials`
        ? (t.credentials = `include`)
        : e.crossOrigin === `anonymous`
          ? (t.credentials = `omit`)
          : (t.credentials = `same-origin`),
      t
    );
  }
  function n(e) {
    if (e.ep) return;
    e.ep = !0;
    let n = t(e);
    fetch(e.href, n);
  }
})();
var e = [],
  t = null;
function n() {
  if (t || e.length === 0) return;
  t = e.shift();
  let r = document.getElementById(`app-dialog`),
    i = document.getElementById(`app-dialog-title`),
    a = document.getElementById(`app-dialog-message`),
    o = document.getElementById(`app-dialog-cancel`),
    s = document.getElementById(`app-dialog-confirm`);
  ((r.dataset.type = t.type),
    (i.textContent = t.title),
    (a.textContent = t.message),
    (a.style.whiteSpace = `pre-wrap`),
    (s.textContent = t.confirmText),
    (o.textContent = t.cancelText),
    (o.hidden = !t.isConfirm),
    (r.hidden = !1),
    s.focus());
  let c = (e) => {
    ((r.hidden = !0), t.resolve(e), (t = null), n());
  };
  ((s.onclick = () => c(!0)),
    (o.onclick = () => c(!1)),
    (r.onkeydown = (e) => {
      (e.key === `Escape` && c(!1), e.key === `Enter` && c(!0));
    }));
}
function r(t) {
  return new Promise((r) => {
    (e.push({
      title: `GTFS Editor`,
      type: `info`,
      confirmText: `OK`,
      cancelText: `Cancel`,
      ...t,
      resolve: r,
    }),
      n());
  });
}
function i(e, t = {}) {
  return r({ ...t, message: String(e), isConfirm: !1 });
}
function a(e, t = {}) {
  return r({ ...t, message: String(e), isConfirm: !0 });
}
((window.showEditorAlert = (e, t) => void i(e, t)),
  (window.alert = (e) => void i(e)));
var { createClient: o } = supabase,
  s = o(
    `https://pjkwfayeslzbafawkies.supabase.co`,
    `sb_publishable_YGnwXMg4_wlOGoQGOFWImw_SZI105U2`,
  );
async function c(e) {
  if (!e) return !1;
  let { data: t, error: n } = await s
    .from(`admin_users`)
    .select(`user_id`)
    .eq(`user_id`, e)
    .maybeSingle();
  if (n) throw (console.error(`Failed to verify administrator access:`, n), n);
  return !!t;
}
async function l(e, t) {
  if (!e.lat || !t.lat) return;
  let { data: n, error: r } = await s
    .from(`stops`)
    .select(`*`)
    .gte(`stop_lat`, e.lat)
    .lte(`stop_lat`, t.lat)
    .gte(`stop_lon`, e.lng)
    .lte(`stop_lon`, t.lng)
    .limit(1e3);
  if (r) {
    console.error(`Error fetching data:`, r.message);
    return;
  }
  return n || [];
}
async function u(e) {
  let { error: t } = await s.from(`routes`).delete().eq(`route_id`, e);
  return t
    ? (console.error(`Failed to delete route ${e}:`, t.message),
      alert(`Database Error: ${t.message}`),
      !1)
    : !0;
}
async function d(e, t) {
  let { data: n, error: r } = await s
    .from(`routes`)
    .update({ route_long_name: t })
    .eq(`route_long_name`, e)
    .select();
  return r
    ? (console.error(`Failed to update route name:`, r.message),
      alert(`Database Error: ${r.message}`),
      !1)
    : !n || n.length === 0
      ? (console.error(`Update failed: 0 rows affected. Check RLS policies.`),
        alert(
          `Update Failed: Permission denied by database policies or route not found.`,
        ),
        !1)
      : !0;
}
async function f(e) {
  if (!e.trim()) return [];
  let t = e.trim().split(/\s+/),
    n = s.from(`routes`).select(`route_id, route_long_name`);
  t.forEach((e) => {
    n = n.ilike(`route_long_name`, `%${e}%`);
  });
  let { data: r, error: i } = await n.limit(5);
  return i ? (console.error(`Error querying routes:`, i.message), []) : r;
}
async function p(e) {
  if (!e) return [];
  let { data: t, error: n } = await s
    .from(`trips`)
    .select(`trip_id`)
    .eq(`route_id`, e);
  return n
    ? (console.error(`Error fetching associated trips:`, n.message), [])
    : t;
}
async function m(e) {
  if (!e) return [];
  let { data: t, error: n } = await s
    .from(`stop_times`)
    .select(
      `trip_id, stop_sequence, stop_id, stops(stop_name, stop_lat, stop_lon)`,
    )
    .eq(`trip_id`, e)
    .order(`stop_sequence`, { ascending: !0 });
  return n ? (console.error(`Error fetching stop times:`, n.message), []) : t;
}
async function h(e, t) {
  let n = t.map((e) => e.stop_id),
    { error: r } = await s.rpc(`replace_trip_stop_times`, {
      p_trip_id: e,
      p_stop_ids: n,
    });
  return r
    ? (console.error(`Failed to replace stop times for trip ${e}:`, r.message),
      alert(`Save Error: ${r.message}`),
      !1)
    : !0;
}
async function g(e, t, n, r) {
  if (!e || !t || !n || !r) return !1;
  let { error: i } = await s
    .from(`stops`)
    .insert([{ stop_id: e, stop_name: t, stop_lat: n, stop_lon: r }]);
  return i
    ? (console.error(`Error inserting new stop:`, i.message),
      alert(`Failed to save stop: ${i.message}`),
      !1)
    : !0;
}
async function _(e, t, n, r) {
  let { error: i } = await s
    .from(`stops`)
    .update({ stop_name: t, stop_lat: n, stop_lon: r })
    .eq(`stop_id`, e);
  return i
    ? (console.error(`Failed to update stop ${e}:`, i.message),
      alert(`Database Error during stop update: ${i.message}`),
      !1)
    : !0;
}
async function ee(e) {
  let { error: t } = await s.from(`stops`).delete().eq(`stop_id`, e);
  return t
    ? (console.error(`Failed to delete stop ${e}:`, t.message),
      t.code === `23503`
        ? alert(
            `Cannot delete stop ${e} because it is currently used in active trip sequences (stop_times). Remove it from those trips first.`,
          )
        : alert(`Database Error: ${t.message}`),
      !1)
    : !0;
}
async function v(e) {
  if (!e || e.length === 0) return !1;
  let { error: t } = await s.from(`stops`).delete().in(`stop_id`, e);
  return t
    ? (console.error(`Failed to batch delete stops:`, t.message),
      t.code === `23503`
        ? alert(
            `Mass deletion aborted: Some selected stops are currently being used in active trip sequences (stop_times). Please clear them from your trip schedules first.`,
          )
        : alert(`Database Error during mass deletion: ${t.message}`),
      !1)
    : !0;
}
async function y() {
  let { data: e, error: t } = await s.rpc(`get_next_ltfrb_stop_id`);
  return t
    ? (console.error(`Failed to compute next stop ID via RPC:`, t.message),
      alert(`Error generating next stop ID: ` + t.message),
      `LTFRB_0001`)
    : e || `LTFRB_0001`;
}
async function b(e) {
  let { data: t, error: n } = await s
    .from(`routes`)
    .select(`route_id`)
    .ilike(`route_id`, `%${e}%`)
    .order(`route_id`, { ascending: !1 })
    .limit(1);
  if (n) return (alert(n.message || n), null);
  let r = 0;
  if (t && t.length > 0 && t[0].route_id) {
    let e = t[0].route_id.match(/\d+/);
    r = e ? parseInt(e[0], 10) : 0;
  }
  return `LTFRB_${e}${r + 1}`;
}
async function x() {
  try {
    let { data: e, error: t } = await s
      .from(`trips`)
      .select(`trip_id`)
      .order(`trip_id`, { ascending: !1 })
      .limit(1);
    if (t) throw t;
    let n = 0;
    if (e && e.length > 0 && e[0].trip_id) {
      let t = parseInt(e[0].trip_id.trim(), 10);
      isNaN(t) || (n = t);
    }
    return [`${n + 1}`, `${n + 2}`];
  } catch (e) {
    console.error(`Error in generateTwoTripIds:`, e);
    let t = Date.now();
    return [`${t}`, `${t + 1}`];
  }
}
async function S() {
  let e = 0,
    t = 1e3;
  for (let n = 0; ; n += t) {
    let { data: r, error: i } = await s
      .from(`trips`)
      .select(`trip_id`)
      .range(n, n + t - 1);
    if (i) throw i;
    if (
      ((r || []).forEach((t) => {
        let n = Number.parseInt(String(t.trip_id).trim(), 10);
        Number.isSafeInteger(n) && (e = Math.max(e, n));
      }),
      !r || r.length < t)
    )
      break;
  }
  return String(e + 1);
}
async function C(e, t) {
  let { error: n } = await s
    .from(`trips`)
    .insert([{ route_id: e, trip_id: t }]);
  return n
    ? (console.error(`Failed to create trip:`, n.message),
      alert(`Error creating trip: ${n.message}`),
      !1)
    : !0;
}
async function w(e, t, n) {
  try {
    let r;
    if (
      ((r = e.includes(`TODA`)
        ? 1
        : e.includes(`PUJ`)
          ? 3
          : e.includes(`PUB`)
            ? 4
            : e.includes(`UVE`)
              ? 5
              : e.includes(`PUMJ`)
                ? 7
                : 3),
      !Array.isArray(n) || n.length < 2)
    )
      return (
        alert(`At least two trip IDs are required to create a route.`),
        !1
      );
    let { error: i } = await s.rpc(`create_route_with_trips`, {
      p_route_id: e,
      p_route_long_name: t,
      p_route_type: r,
      p_trip_ids: n,
    });
    return i
      ? (console.error(`Failed to create route and trips:`, i),
        alert(`Error creating route: ${i.message}`),
        !1)
      : !0;
  } catch (e) {
    return (
      console.error(`Unexpected failure inside createNewRoute():`, e),
      alert(
        `An unexpected error occurred while creating the route: ${e.message}`,
      ),
      !1
    );
  }
}
var te = document.getElementById(`auth-screen`),
  ne = document.querySelector(`.workstation`),
  re = document.getElementById(`login-form`),
  T = document.getElementById(`login-button`),
  ie = document.getElementById(`auth-message`),
  ae = document.getElementById(`sign-out-btn`);
function oe(e = ``) {
  ((ne.hidden = !0), (te.hidden = !1), (ie.textContent = e));
}
function se() {
  ((te.hidden = !0),
    (ne.hidden = !1),
    window.dispatchEvent(new Event(`gtfs-editor-visible`)));
}
async function ce(e) {
  if (!e) return (oe(), !1);
  try {
    if (!(await c(e.user.id)))
      return (
        await s.auth.signOut(),
        oe(`This account does not have administrator access.`),
        !1
      );
  } catch (e) {
    return (
      console.error(`Administrator verification failed:`, e),
      await s.auth.signOut(),
      oe(
        `Unable to verify administrator access: ${e.message || `database request failed.`}`,
      ),
      !1
    );
  }
  return (se(), !0);
}
(re.addEventListener(`submit`, async (e) => {
  (e.preventDefault(),
    (ie.textContent = ``),
    (T.disabled = !0),
    (T.textContent = `Signing in...`));
  let { data: t, error: n } = await s.auth.signInWithPassword({
    email: document.getElementById(`login-email`).value.trim(),
    password: document.getElementById(`login-password`).value,
  });
  (n
    ? (ie.textContent =
        n.message || `Unable to sign in with those credentials.`)
    : await ce(t?.session),
    (T.disabled = !1),
    (T.textContent = `Sign in`));
}),
  ae.addEventListener(`click`, () => s.auth.signOut()),
  s.auth.onAuthStateChange((e, t) => {
    window.setTimeout(() => ce(t), 0);
  }));
var {
  data: { session: le },
} = await s.auth.getSession();
await ce(le);
var ue = document.getElementById(`build-bundle-btn`),
  de = document.getElementById(`bundle-status`),
  fe = `http://127.0.0.1:8000`.replace(/\/$/, ``);
ue.addEventListener(`click`, async () => {
  if (!fe) {
    de.textContent = `Bundle service is not configured. Set VITE_BUNDLE_API_URL.`;
    return;
  }
  ((ue.disabled = !0),
    (de.textContent = `Building bundle… This may take a few minutes.`));
  try {
    let {
      data: { session: e },
    } = await s.auth.getSession();
    if (!e?.access_token)
      throw Error(`Your session has expired. Sign in again.`);
    let t = await fetch(`${fe}/admin/build-gtfs-bundle`, {
        method: `POST`,
        headers: { Authorization: `Bearer ${e.access_token}` },
      }),
      n = await t.json().catch(() => ({}));
    if (!t.ok) throw Error(n.detail || `Build failed (${t.status})`);
    de.textContent = `Created ${n.filename} (${n.compressed_size_bytes.toLocaleString()} bytes).`;
  } catch (e) {
    (console.error(`GTFS bundle build failed:`, e),
      (de.textContent = e.message || `Unable to contact the bundle service.`));
  } finally {
    ue.disabled = !1;
  }
});
function pe(e) {
  let t = L.map(e, { minZoom: 12 }).setView(
    [14.588174988912147, 121.04466079942593],
    14,
  );
  L.tileLayer(`https://tile.openstreetmap.org/{z}/{x}/{y}.png`, {
    maxZoom: 19,
    attribution: `&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>`,
  }).addTo(t);
  let n = L.layerGroup().addTo(t),
    r = L.layerGroup().addTo(t),
    i = L.layerGroup().addTo(t),
    a = {},
    o = {};
  return {
    map: t,
    stopsLayer: n,
    routeLineLayer: r,
    activeTripStopsLayer: i,
    coordinatesCache: a,
    markerCache: o,
    invalidateSize: () => t.invalidateSize(),
    clearStops: () => {
      (n.clearLayers(), Object.keys(o).forEach((e) => delete o[e]));
    },
    clearTrip: () => {
      (r.clearLayers(), i.clearLayers());
    },
    drawSequence(e, t) {
      this.clearTrip();
      let n = [];
      (e.forEach((e, r) => {
        let a = t(e);
        if (!a) return;
        let o = [a.lat, a.lon];
        (n.push(o),
          L.marker(o)
            .bindPopup(`Sequence #${r + 1}<br>Stop ID: ${e}`)
            .addTo(i));
      }),
        n.length > 1 &&
          L.polyline(n, { color: `#3b82f6`, weight: 4, opacity: 0.9 }).addTo(
            r,
          ));
    },
  };
}
function me(e, t) {
  return e?.trim()
    ? { valid: !0, error: null }
    : { valid: !1, error: `${t} is required.` };
}
function he(e, t) {
  return Number.isFinite(e) &&
    Number.isFinite(t) &&
    e >= -90 &&
    e <= 90 &&
    t >= -180 &&
    t <= 180
    ? { valid: !0, error: null }
    : {
        valid: !1,
        error: `Coordinates must be valid latitude/longitude values.`,
      };
}
function ge(e, { allowEmpty: t = !0 } = {}) {
  let n = e.map((e) => e.trim());
  return !t && n.length === 0
    ? { valid: !1, error: `At least one stop is required.` }
    : n.some((e) => !e)
      ? { valid: !1, error: `Every sequence row must contain a Stop ID.` }
      : new Set(n).size === n.length
        ? { valid: !0, error: null }
        : { valid: !1, error: `A stop may only appear once in a sequence.` };
}
function _e(e) {
  return !Array.isArray(e) || e.length < 2
    ? { valid: !1, error: `At least two trip IDs are required.` }
    : e.some((e) => !e?.trim()) ||
        new Set(e.map((e) => e.trim())).size !== e.length
      ? { valid: !1, error: `Trip IDs must be non-empty and unique.` }
      : { valid: !0, error: null };
}
function ve(e) {
  return ge(e);
}
function ye(e, t) {
  let n = me(e, `Route name`);
  return n.valid ? _e(t) : n;
}
function be(e, t, n) {
  let r = me(e, `Stop name`);
  return r.valid ? he(t, n) : r;
}
function xe(e, t) {
  let n = document.createElement(`div`);
  ((n.className = `clearable-input`),
    e.parentNode.insertBefore(n, e),
    n.appendChild(e));
  let r = document.createElement(`button`);
  return (
    (r.type = `button`),
    (r.className = `clear-input-btn`),
    r.setAttribute(
      `aria-label`,
      `Clear ${e.getAttribute(`aria-label`) || e.placeholder || `input`}`,
    ),
    (r.title = `Clear`),
    (r.textContent = `×`),
    n.appendChild(r),
    r.addEventListener(`click`, () => {
      ((e.value = ``),
        e.dispatchEvent(new Event(`input`, { bubbles: !0 })),
        t?.(),
        e.focus());
    }),
    { wrapper: n, button: r }
  );
}
function Se(e, t, n, { onUpdated: r, onDeleted: i } = {}) {
  let o = document.createElement(`div`);
  o.style.minWidth = `220px`;
  let s = document.createElement(`div`);
  if (n != null) {
    let e = document.createElement(`strong`);
    ((e.textContent = `Sequence #${n}`),
      s.append(e, document.createElement(`br`)));
  }
  let c = document.createElement(`strong`);
  c.textContent = e.stop_name || `Unknown stop`;
  let l = document.createElement(`code`);
  l.textContent = e.stop_id;
  let u = document.createElement(`small`);
  ((u.style.color = `#6b7280`),
    (u.textContent = `${Number(e.stop_lat).toFixed(5)}, ${Number(e.stop_lon).toFixed(5)}`),
    s.append(
      c,
      document.createElement(`br`),
      document.createTextNode(`ID: `),
      l,
      document.createElement(`br`),
      u,
    ));
  let d = document.createElement(`div`);
  d.style.display = `none`;
  let f = document.createElement(`input`);
  ((f.value = e.stop_name || ``),
    (f.style.width = `100%`),
    (f.style.marginBottom = `6px`));
  let p = document.createElement(`input`);
  ((p.value = `${e.stop_lat}, ${e.stop_lon}`),
    (p.style.width = `100%`),
    (p.style.marginBottom = `10px`));
  let m = document.createElement(`button`);
  ((m.textContent = `Save Changes`),
    (m.style.width = `100%`),
    (m.style.background = `#10b981`),
    (m.style.color = `white`),
    (m.style.border = `none`),
    (m.style.padding = `4px`),
    (m.style.cursor = `pointer`),
    d.append(
      `Edit Stop Name:`,
      f,
      document.createElement(`br`),
      `Coordinates (Lat, Lon):`,
      p,
      m,
    ));
  let h = null;
  t.on(`dragend`, async () => {
    let n = t.getLatLng();
    p.value = `${n.lat.toFixed(6)}, ${n.lng.toFixed(6)}`;
    let i = { lat: Number(e.stop_lat), lon: Number(e.stop_lon) };
    (await _(e.stop_id, e.stop_name, n.lat, n.lng))
      ? ((e.stop_lat = n.lat),
        (e.stop_lon = n.lng),
        (u.textContent = `${n.lat.toFixed(5)}, ${n.lng.toFixed(5)}`),
        r?.(e))
      : (t.setLatLng([i.lat, i.lon]), (p.value = `${i.lat}, ${i.lon}`));
  });
  let g = document.createElement(`div`);
  ((g.style.display = `flex`),
    (g.style.gap = `6px`),
    (g.style.marginTop = `8px`));
  let v = document.createElement(`button`);
  v.textContent = `Update`;
  let y = document.createElement(`button`);
  return (
    (y.textContent = `Delete`),
    (v.style.flex = `7`),
    (y.style.flex = `3`),
    g.append(v, y),
    o.append(s, d, g),
    v.addEventListener(`click`, () => {
      let n = d.style.display !== `none`;
      (n
        ? (t.dragging.disable(),
          t.setLatLng([h.lat, h.lon]),
          (p.value = `${h.lat}, ${h.lon}`))
        : ((h = { lat: Number(e.stop_lat), lon: Number(e.stop_lon) }),
          t.dragging.enable()),
        (d.style.display = n ? `none` : `block`),
        (s.style.display = n ? `block` : `none`),
        (v.textContent = n ? `Update` : `Cancel`));
    }),
    m.addEventListener(`click`, async () => {
      let n = f.value.trim(),
        [i, a] = p.value.split(`,`).map(Number),
        o = be(n, i, a);
      if (!o.valid) return alert(o.error);
      ((m.disabled = !0),
        (await _(e.stop_id, n, i, a)) &&
          (Object.assign(e, { stop_name: n, stop_lat: i, stop_lon: a }),
          (c.textContent = n),
          (u.textContent = `${i.toFixed(5)}, ${a.toFixed(5)}`),
          t.setLatLng([i, a]),
          t.dragging.disable(),
          t.closePopup(),
          r?.(e)),
        (m.disabled = !1));
    }),
    y.addEventListener(`click`, async () => {
      (await a(
        `Are you sure you want to permanently delete stop "${e.stop_name}" (${e.stop_id})?`,
        { title: `Delete stop`, type: `warning`, confirmText: `Delete` },
      )) &&
        ((y.disabled = !0),
        (await ee(e.stop_id)) ? (t.closePopup(), i?.(e)) : (y.disabled = !1));
    }),
    o
  );
}
var E = pe(`map`),
  D = E.map;
window.addEventListener(`gtfs-editor-visible`, () => {
  window.setTimeout(() => D.invalidateSize(), 100);
});
var O = E.markerCache,
  k = E.stopsLayer,
  Ce = E.routeLineLayer,
  we = E.activeTripStopsLayer,
  A = E.coordinatesCache,
  j = {},
  Te = null,
  M = null,
  N = [],
  Ee = {},
  De = {};
async function Oe(e = je) {
  let t = D.getBounds(),
    n = t.getSouthWest(),
    r = t.getNorthEast();
  ((Ee.lat = n.lat), (Ee.lng = n.lng), (De.lat = r.lat), (De.lng = r.lng));
  let i = await l(Ee, De);
  if (e !== je || !ke.checked) return;
  k.clearLayers();
  for (let e in O) delete O[e];
  if (!i) return;
  let o = D.getCenter();
  (i
    .sort((e, t) => {
      let n = (e) => (e.stop_lat - o.lat) ** 2 + (e.stop_lon - o.lng) ** 2;
      return n(e) - n(t);
    })
    .slice(0, 10)
    .forEach((e) => {
      ((A[e.stop_id] = { lat: e.stop_lat, lon: e.stop_lon }),
        (j[e.stop_id] = e));
      let t = L.marker([e.stop_lat, e.stop_lon]);
      O[e.stop_id] = t;
      let n = document.createElement(`div`);
      n.style.minWidth = `220px`;
      let r = document.createElement(`div`),
        i = document.createElement(`strong`);
      i.textContent = e.stop_name;
      let o = document.createElement(`br`),
        s = document.createTextNode(`ID: `),
        c = document.createElement(`code`);
      c.textContent = e.stop_id;
      let l = document.createElement(`br`),
        u = document.createElement(`small`);
      ((u.style.color = `#6b7280`),
        (u.textContent = `${e.stop_lat.toFixed(5)}, ${e.stop_lon.toFixed(5)}`),
        r.appendChild(i),
        r.appendChild(o),
        r.appendChild(s),
        r.appendChild(c),
        r.appendChild(l),
        r.appendChild(u));
      let d = document.createElement(`div`);
      d.style.display = `none`;
      let f = document.createElement(`label`);
      ((f.textContent = `Edit Stop Name:`),
        (f.style.fontSize = `12px`),
        (f.style.fontWeight = `bold`));
      let p = document.createElement(`input`);
      ((p.type = `text`),
        (p.value = e.stop_name),
        (p.style.width = `100%`),
        (p.style.marginBottom = `6px`),
        (p.style.padding = `4px`));
      let m = document.createElement(`label`);
      ((m.textContent = `Coordinates (Lat, Lon):`),
        (m.style.fontSize = `12px`),
        (m.style.fontWeight = `bold`));
      let h = document.createElement(`input`);
      ((h.type = `text`),
        (h.value = `${e.stop_lat}, ${e.stop_lon}`),
        (h.style.width = `100%`),
        (h.style.marginBottom = `10px`),
        (h.style.padding = `4px`),
        (h.placeholder = `e.g. 14.588, 121.044`));
      let g = null;
      t.on(`dragend`, async () => {
        let n = t.getLatLng();
        h.value = `${n.lat.toFixed(6)}, ${n.lng.toFixed(6)}`;
        let r = { lat: e.stop_lat, lon: e.stop_lon };
        (await _(e.stop_id, e.stop_name, n.lat, n.lng))
          ? ((e.stop_lat = n.lat),
            (e.stop_lon = n.lng),
            (A[e.stop_id] = { lat: n.lat, lon: n.lng }),
            (u.textContent = `${n.lat.toFixed(5)}, ${n.lng.toFixed(5)}`),
            P())
          : (t.setLatLng([r.lat, r.lon]), (h.value = `${r.lat}, ${r.lon}`));
      });
      let v = document.createElement(`button`);
      ((v.textContent = `Save Changes`),
        (v.style.width = `100%`),
        (v.style.background = `#10b981`),
        (v.style.color = `white`),
        (v.style.border = `none`),
        (v.style.padding = `4px`),
        (v.style.borderRadius = `4px`),
        (v.style.cursor = `pointer`),
        (v.style.fontWeight = `bold`),
        (v.style.marginBottom = `8px`),
        d.appendChild(f),
        d.appendChild(p),
        d.appendChild(m),
        d.appendChild(h),
        d.appendChild(v));
      let y = document.createElement(`div`);
      ((y.style.display = `flex`),
        (y.style.gap = `6px`),
        (y.style.marginTop = `8px`));
      let b = document.createElement(`button`);
      ((b.textContent = `Update`),
        (b.style.width = `70%`),
        (b.style.background = `#3b82f6`),
        (b.style.color = `white`),
        (b.style.border = `none`),
        (b.style.padding = `6px 8px`),
        (b.style.borderRadius = `4px`),
        (b.style.cursor = `pointer`),
        (b.style.fontWeight = `bold`));
      let x = document.createElement(`button`);
      ((x.textContent = `Delete`),
        (x.style.width = `30%`),
        (x.style.background = `#ef4444`),
        (x.style.color = `white`),
        (x.style.border = `none`),
        (x.style.padding = `6px 4px`),
        (x.style.borderRadius = `4px`),
        (x.style.cursor = `pointer`),
        (x.style.fontWeight = `bold`),
        (x.style.fontSize = `11px`),
        y.appendChild(b),
        y.appendChild(x),
        n.appendChild(r),
        n.appendChild(d),
        n.appendChild(y),
        t.bindPopup(n),
        k.addLayer(t),
        t.on(`click`, () => Be(e.stop_id)),
        b.addEventListener(`click`, () => {
          if (d.style.display === `none`) {
            let e = t.getLatLng();
            ((g = { lat: e.lat, lon: e.lng }),
              t.dragging.enable(),
              (r.style.display = `none`),
              (d.style.display = `block`),
              (b.textContent = `Cancel`),
              (b.style.background = `#6b7280`),
              p.focus());
          } else
            (t.dragging.disable(),
              t.setLatLng([g.lat, g.lon]),
              (r.style.display = `block`),
              (d.style.display = `none`),
              (b.textContent = `Update`),
              (b.style.background = `#3b82f6`),
              (p.value = e.stop_name),
              (h.value = `${e.stop_lat}, ${e.stop_lon}`));
        }),
        v.addEventListener(`click`, async () => {
          let n = p.value.trim(),
            a = h.value.trim();
          if (!n) {
            alert(`Stop Name cannot be left blank!`);
            return;
          }
          let o = a.split(`,`);
          if (o.length < 2) {
            alert(`Coordinates must be separated by a comma (e.g. lat, lon)`);
            return;
          }
          let s = parseFloat(o[0].trim()),
            c = parseFloat(o[1].trim());
          if (isNaN(s) || isNaN(c)) {
            alert(
              `Invalid coordinate format. Please ensure both values are valid numeric decimals.`,
            );
            return;
          }
          ((v.disabled = !0),
            (v.textContent = `Updating...`),
            (await _(e.stop_id, n, s, c))
              ? ((e.stop_name = n),
                (e.stop_lat = s),
                (e.stop_lon = c),
                (A[e.stop_id] = { lat: s, lon: c }),
                (i.textContent = n),
                (u.textContent = `${s.toFixed(5)}, ${c.toFixed(5)}`),
                t.setLatLng([s, c]),
                t.dragging.disable(),
                (r.style.display = `block`),
                (d.style.display = `none`),
                (b.textContent = `Update`),
                (b.style.background = `#3b82f6`),
                t.closePopup(),
                P())
              : ((v.disabled = !1), (v.textContent = `Save Changes`)));
        }),
        x.addEventListener(`click`, async () => {
          (await a(
            `Are you sure you want to permanently delete stop "${e.stop_name}" (${e.stop_id})?`,
            { title: `Delete stop`, type: `warning`, confirmText: `Delete` },
          )) &&
            ((x.disabled = !0),
            (x.textContent = `...`),
            (await ee(e.stop_id))
              ? (k.removeLayer(t),
                delete O[e.stop_id],
                A[e.stop_id] && delete A[e.stop_id],
                alert(`Stop "${e.stop_name}" was successfully deleted.`),
                P())
              : ((x.disabled = !1), (x.textContent = `Delete`)));
        }),
        t.on(`contextmenu`, (e) => {
          (L.DomEvent.stopPropagation(e),
            t.openPopup(),
            d.style.display === `none` && b.click(),
            h.focus(),
            h.select());
        }));
    }),
    P());
}
var ke = document.getElementById(`load-stops-toggle`),
  Ae = null,
  je = 0;
function Me() {
  ke.checked &&
    (clearTimeout(Ae),
    (Ae = setTimeout(() => {
      Oe(++je);
    }, 250)));
}
(ke.addEventListener(`change`, () => {
  ke.checked
    ? Me()
    : (k.clearLayers(), Object.keys(O).forEach((e) => delete O[e]));
}),
  D.on(`moveend`, Me));
function P() {
  (Ce.clearLayers(), we.clearLayers());
  let e = [];
  (K.querySelectorAll(`.editor-row`).forEach((t, n) => {
    let r = t.querySelector(`.input-stop-id`);
    if (r) {
      let t = r.value.trim(),
        i = n + 1;
      if (t && A[t]) {
        let n = A[t],
          r = [n.lat, n.lon];
        e.push(r);
        let a = L.marker(r, { draggable: !0 }),
          o = j[t] || {
            stop_id: t,
            stop_name: `Unknown stop`,
            stop_lat: n.lat,
            stop_lon: n.lon,
          };
        (a.bindPopup(
          Se(o, a, i, {
            onUpdated: (e) => {
              ((j[t] = e), (A[t] = { lat: e.stop_lat, lon: e.stop_lon }), P());
            },
            onDeleted: (e) => {
              ([...K.querySelectorAll(`.editor-row`)]
                .find(
                  (t) =>
                    t.querySelector(`.input-stop-id`)?.value.trim() ===
                    e.stop_id,
                )
                ?.remove(),
                He(),
                J(),
                delete j[e.stop_id],
                delete A[e.stop_id],
                P());
            },
          }),
        ),
          we.addLayer(a));
      }
    }
  }),
    e.length > 1 &&
      ((Te = L.polyline(e, { color: `#3b82f6`, weight: 4, opacity: 0.9 })),
      Ce.addLayer(Te)));
}
var Ne = document.getElementById(`route-search-form`),
  F = document.getElementById(`route-input`),
  I = document.getElementById(`route-dropdown`),
  R = document.getElementById(`display-route-name`),
  Pe = document.getElementById(`display-route-id`),
  z = document.getElementById(`display-route-trips`),
  Fe = document.getElementById(`active-trip-id`);
xe(F, () => {
  ((M = null),
    (N = []),
    (R.textContent = `None selected`),
    (Pe.textContent = `None selected`),
    (z.textContent = `None found`),
    (U.style.display = `none`),
    X());
}).button;
var B = document.getElementById(`btn-create-route`),
  Ie = document.getElementById(`btn-clear-trip`),
  Le = [`PUJ`, `PUB`, `UVE`, `TODA`, `PUMJ`],
  Re = !1,
  V = null,
  H = null;
B.addEventListener(`click`, async () => {
  if (Re) {
    (V && V.remove(),
      (Re = !1),
      (B.textContent = `Create Route`),
      (B.style.backgroundColor = `#10b981`));
    return;
  }
  ((Re = !0),
    (B.textContent = `Cancel Create`),
    (B.style.backgroundColor = `#6b7280`),
    (V = document.createElement(`form`)),
    (V.id = `create-route-form`),
    (V.style.marginTop = `12px`),
    (V.style.padding = `12px`),
    (V.style.border = `1px solid #e5e7eb`),
    (V.style.borderRadius = `6px`),
    (V.style.background = `#f9fafb`),
    (V.style.display = `flex`),
    (V.style.flexDirection = `column`),
    (V.style.gap = `8px`));
  let e = document.createElement(`label`);
  ((e.textContent = `Vehicle Type Prefix:`),
    (e.style.fontSize = `12px`),
    (e.style.fontWeight = `bold`));
  let t = document.createElement(`select`);
  ((t.id = `vehicle-prefix-select`),
    (t.style.padding = `6px`),
    (t.style.borderRadius = `4px`),
    Le.forEach((e) => {
      let n = document.createElement(`option`);
      ((n.value = e), (n.textContent = e), t.appendChild(n));
    }));
  let n = document.createElement(`label`);
  ((n.textContent = `Route Long Name:`),
    (n.style.fontSize = `12px`),
    (n.style.fontWeight = `bold`));
  let r = document.createElement(`input`);
  ((r.type = `text`),
    (r.id = `input-route-long-name`),
    (r.placeholder = `e.g. Cubao - Fairview via East Ave`),
    (r.style.padding = `6px`),
    (r.style.borderRadius = `4px`),
    (r.style.border = `1px solid #ccc`));
  let i = document.createElement(`label`);
  ((i.textContent = `Auto-Generated Route ID:`),
    (i.style.fontSize = `12px`),
    (i.style.fontWeight = `bold`));
  let a = document.createElement(`input`);
  ((a.type = `text`),
    (a.id = `input-route-id`),
    (a.disabled = !0),
    (a.value = `Generating...`),
    (a.style.padding = `6px`),
    (a.style.borderRadius = `4px`),
    (a.style.backgroundColor = `#e5e7eb`),
    (a.style.border = `1px solid #ccc`));
  let o = document.createElement(`label`);
  ((o.textContent = `Auto-Generated Trip IDs (Outbound / Inbound):`),
    (o.style.fontSize = `12px`),
    (o.style.fontWeight = `bold`));
  let s = document.createElement(`input`);
  ((s.type = `text`),
    (s.id = `input-trip-ids`),
    (s.disabled = !0),
    (s.value = `Generating...`),
    (s.style.padding = `6px`),
    (s.style.borderRadius = `4px`),
    (s.style.backgroundColor = `#e5e7eb`),
    (s.style.border = `1px solid #ccc`));
  let c = document.createElement(`button`);
  ((c.type = `submit`),
    (c.textContent = `Save New Route`),
    (c.style.marginTop = `8px`),
    (c.style.padding = `8px`),
    (c.style.backgroundColor = `#10b981`),
    (c.style.color = `white`),
    (c.style.border = `none`),
    (c.style.borderRadius = `4px`),
    (c.style.fontWeight = `bold`),
    (c.style.cursor = `pointer`),
    V.appendChild(e),
    V.appendChild(t),
    V.appendChild(n),
    V.appendChild(r),
    V.appendChild(i),
    V.appendChild(a),
    V.appendChild(o),
    V.appendChild(s),
    V.appendChild(c),
    B.parentNode.appendChild(V));
  let l = [],
    u = async () => {
      let e = t.value,
        n = await b(e);
      ((l = await x()), (a.value = n), (s.value = l.join(`, `)));
    };
  (await u(),
    t.addEventListener(`change`, u),
    V.addEventListener(`submit`, async (e) => {
      e.preventDefault();
      let t = r.value.trim(),
        n = a.value;
      if (!t) {
        (alert(`Please enter a Route Long Name.`), r.focus());
        return;
      }
      let i = ye(t, l);
      if (!i.valid) {
        alert(i.error);
        return;
      }
      ((c.disabled = !0),
        (await w(n, t, l))
          ? (alert(
              `Route "${t}" (${n}) and trips [${l.join(`, `)}] created successfully!`,
            ),
            (F.value = t),
            (R.textContent = t),
            (Pe.textContent = n),
            X(),
            (N = l.map((e) => ({ trip_id: e }))),
            We(N),
            (M = n),
            V.remove(),
            (Re = !1),
            (B.textContent = `Create Route`),
            (B.style.backgroundColor = `#10b981`))
          : ((c.disabled = !1), (c.textContent = `Save New Route`)));
    }));
});
var U = document.createElement(`div`);
((U.style.display = `none`),
  (U.style.gap = `8px`),
  (U.style.marginTop = `12px`),
  (U.style.width = `100%`));
var W = document.createElement(`button`);
((W.textContent = `Update Route`),
  (W.style.width = `70%`),
  (W.style.background = `#3b82f6`),
  (W.style.color = `white`),
  (W.style.border = `none`),
  (W.style.padding = `8px 12px`),
  (W.style.borderRadius = `4px`),
  (W.style.cursor = `pointer`),
  (W.style.fontWeight = `bold`));
var G = document.createElement(`button`);
((G.textContent = `Delete Route`),
  (G.style.width = `30%`),
  (G.style.background = `#dc2626`),
  (G.style.color = `white`),
  (G.style.border = `none`),
  (G.style.padding = `8px 12px`),
  (G.style.borderRadius = `4px`),
  (G.style.cursor = `pointer`),
  (G.style.fontWeight = `bold`),
  (G.style.fontSize = `12px`),
  U.appendChild(W),
  U.appendChild(G));
var ze = document.querySelector(`.route-display-meta`);
(ze && ze.appendChild(U),
  B.addEventListener(`click`, () => {}),
  Ne.addEventListener(`submit`, async (e) => {
    e.preventDefault();
    let t = F.value,
      n = await f(t);
    if (((I.textContent = ``), n.length === 0)) {
      I.style.display = `none`;
      return;
    }
    (n.forEach((e) => {
      let t = document.createElement(`div`);
      (t.classList.add(`dropdown-item`),
        (t.textContent = e.route_long_name),
        t.addEventListener(`click`, async () => {
          ((F.value = e.route_long_name),
            (R.textContent = e.route_long_name),
            (Pe.textContent = e.route_id),
            (I.style.display = `none`),
            (M = e.route_id),
            (U.style.display = `flex`),
            X(),
            (z.textContent = `Loading trips...`),
            (N = (await p(e.route_id)) || []),
            We(N));
        }),
        I.appendChild(t));
    }),
      (I.style.display = `block`));
  }),
  W.addEventListener(`click`, async () => {
    if (R.querySelector(`input`) === null) {
      let e = R.textContent.trim(),
        t = document.createElement(`input`);
      ((t.type = `text`),
        (t.value = e),
        (t.style.width = `100%`),
        (t.style.padding = `4px 6px`),
        (t.style.fontSize = `14px`),
        (R.textContent = ``),
        R.appendChild(t),
        t.focus(),
        (W.textContent = `Save Route Name`),
        (W.style.background = `#10b981`));
    } else {
      let e = R.querySelector(`input`).value.trim(),
        t = F.value.trim();
      if (!e) {
        alert(`Route Name cannot be left blank!`);
        return;
      }
      if (e === t) {
        ((R.textContent = t),
          (W.textContent = `Update Route`),
          (W.style.background = `#3b82f6`));
        return;
      }
      ((W.disabled = !0),
        (W.textContent = `Saving...`),
        (await d(t, e))
          ? ((F.value = e), (R.textContent = e))
          : (R.textContent = t),
        (W.disabled = !1),
        (W.textContent = `Update Route`),
        (W.style.background = `#3b82f6`));
    }
  }),
  G.addEventListener(`click`, async () => {
    if (!M) return;
    let e = R.textContent;
    if (
      await a(
        `WARNING: Are you sure you want to permanently delete the route "${e}" (${M})?\n\nThis will automatically cascade delete all associated trips and stop sequences via database cascade constraints!`,
        { title: `Delete route`, type: `warning`, confirmText: `Delete` },
      )
    ) {
      ((G.disabled = !0), (G.textContent = `Cascading Deletions...`));
      try {
        if (!(await u(M))) return;
        (alert(`Route "${e}" and all dependencies successfully removed.`),
          (F.value = ``),
          (R.textContent = `---`),
          (Pe.textContent = `---`),
          (z.textContent = `---`),
          (U.style.display = `none`),
          (M = null),
          (K.textContent = ``),
          Y(),
          J(),
          P());
      } finally {
        ((G.disabled = !1), (G.textContent = `Delete Route`));
      }
    }
  }),
  document.addEventListener(`click`, (e) => {
    Ne.contains(e.target) || (I.style.display = `none`);
  }));
var K = document.querySelector(`#stop-sequence-table tbody`),
  q = document.getElementById(`btn-submit-gtfs`);
function Be(e) {
  if (
    !H ||
    [...K.querySelectorAll(`.input-stop-id`)]
      .map((e) => e.value.trim())
      .includes(e)
  )
    return;
  let t = [...K.querySelectorAll(`.editor-row`)].find(
      (e) => !e.querySelector(`.input-stop-id`).value.trim(),
    ),
    n = t || Ve();
  (t || K.appendChild(n),
    (n.querySelector(`.input-stop-id`).value = e),
    He(),
    J(),
    P());
}
function J() {
  K.querySelectorAll(`.editor-row`).forEach((e, t) => {
    let n = e.querySelector(`.input-sequence-display`);
    n && (n.value = t + 1);
  });
}
function Ve() {
  let e = document.createElement(`tr`);
  e.classList.add(`editor-row`);
  let t = document.createElement(`td`);
  t.classList.add(`cell-center`);
  let n = document.createElement(`input`);
  ((n.type = `number`),
    n.classList.add(`input-sequence-display`),
    (n.readOnly = !0),
    t.appendChild(n));
  let r = document.createElement(`td`),
    i = document.createElement(`input`);
  ((i.type = `text`),
    i.classList.add(`input-stop-id`),
    (i.placeholder = `Paste or type Stop ID here...`),
    r.appendChild(i));
  let a = document.createElement(`td`);
  a.classList.add(`cell-center`, `cell-actions`);
  let o = document.createElement(`button`);
  ((o.type = `button`),
    o.classList.add(`btn-action-insert`),
    (o.textContent = `+ Insert`));
  let s = document.createElement(`button`);
  return (
    (s.type = `button`),
    s.classList.add(`btn-action-delete`),
    (s.textContent = `✕`),
    a.appendChild(o),
    a.appendChild(s),
    e.appendChild(t),
    e.appendChild(r),
    e.appendChild(a),
    i.addEventListener(`input`, () => {
      let t = K.querySelectorAll(`.editor-row`);
      (e === t[t.length - 1] && i.value.trim() !== `` && Y(), P());
    }),
    o.addEventListener(`click`, () => {
      let t = Ve();
      (e.insertAdjacentElement(`afterend`, t),
        J(),
        t.querySelector(`.input-stop-id`).focus(),
        P());
    }),
    s.addEventListener(`click`, () => {
      (e.remove(), He(), J(), P());
    }),
    e
  );
}
function Y() {
  let e = Ve();
  (K.appendChild(e), J());
}
function He() {
  let e = K.querySelectorAll(`.editor-row`);
  if (e.length === 0) {
    Y();
    return;
  }
  let t = e[e.length - 1].querySelector(`.input-stop-id`);
  t && t.value.trim() !== `` && Y();
}
function X() {
  ((H = null),
    (Fe.textContent = `None selected`),
    z
      .querySelectorAll(`.trip-button`)
      .forEach((e) => e.classList.remove(`active`)),
    (K.textContent = ``),
    Y(),
    J(),
    P());
}
Y();
async function Ue(e, t) {
  let n = Symbol(e);
  ((Ue.latestRequest = n),
    (H = e),
    (Fe.textContent = e),
    z
      .querySelectorAll(`.trip-button`)
      .forEach((e) => e.classList.toggle(`active`, e === t)),
    z.querySelectorAll(`.trip-button`).forEach((e) => {
      e.disabled = !0;
    }));
  try {
    let t = await m(e);
    if (Ue.latestRequest !== n) return;
    ((K.textContent = ``),
      t &&
        t.length > 0 &&
        (t.forEach((e) => {
          let t = Ve();
          ((t.querySelector(`.input-stop-id`).value = e.stop_id),
            e.stops &&
              ((j[e.stop_id] = {
                stop_id: e.stop_id,
                stop_name: e.stops.stop_name,
                stop_lat: e.stops.stop_lat,
                stop_lon: e.stops.stop_lon,
              }),
              (A[e.stop_id] = {
                lat: e.stops.stop_lat,
                lon: e.stops.stop_lon,
              })),
            K.appendChild(t));
        }),
        console.log(
          `Successfully loaded ${t.length} stop times for Trip: ${e}`,
        )),
      Y(),
      J(),
      P());
  } finally {
    z.querySelectorAll(`.trip-button`).forEach((e) => {
      e.disabled = !1;
    });
  }
}
function We(e) {
  if (
    ((z.textContent = ``),
    (e || []).forEach((e) => {
      let t = document.createElement(`button`);
      ((t.type = `button`),
        (t.className = `trip-button`),
        (t.textContent = e.trip_id || e),
        t.classList.toggle(`active`, t.textContent === H),
        t.addEventListener(`click`, () => Ue(t.textContent, t)),
        z.appendChild(t));
    }),
    M)
  ) {
    let e = document.createElement(`button`);
    ((e.type = `button`),
      (e.className = `add-trip-button`),
      (e.textContent = `+`),
      (e.title = `Create a new trip for this route`),
      e.setAttribute(`aria-label`, `Create a new trip for this route`),
      e.addEventListener(`click`, Ge),
      z.appendChild(e));
  } else (!e || e.length === 0) && (z.textContent = `None found`);
}
async function Ge() {
  if (!M) return;
  let e = z.querySelector(`.add-trip-button`);
  e && ((e.disabled = !0), (e.textContent = `…`));
  try {
    let e = await S();
    (await C(M, e)) && ((N = [...N, { trip_id: e }]), We(N));
  } catch (e) {
    (console.error(`Failed to generate trip ID:`, e),
      alert(`Unable to create trip: ${e.message}`));
  }
}
(Ie.addEventListener(`click`, X),
  q.addEventListener(`click`, async () => {
    let e = H;
    if (!e) {
      alert(`Please select a trip before saving.`);
      return;
    }
    let t = K.querySelectorAll(`.editor-row`),
      n = [];
    for (let r = 0; r < t.length; r++) {
      let i = t[r],
        a = parseInt(i.querySelector(`.input-sequence-display`).value, 10),
        o = i.querySelector(`.input-stop-id`).value.trim();
      if (!(r === t.length - 1 && !o)) {
        if (!o) {
          alert(
            `Validation Error: Row at Sequence ${a} contains an empty Stop ID.`,
          );
          return;
        }
        n.push({ trip_id: e, stop_sequence: a, stop_id: o });
      }
    }
    let r = ve(n.map((e) => e.stop_id));
    if (!r.valid) {
      alert(r.error);
      return;
    }
    ((q.disabled = !0), (q.textContent = `Saving Sequence to DB...`));
    try {
      (await h(e, n))
        ? (alert(
            `Trip sequence schedules for Trip ID "${e}" updated successfully!`,
          ),
          X())
        : alert(
            `Failed to save changes. Check the browser console tools for error logs.`,
          );
    } catch (e) {
      (console.error(`Critical execution breakdown saving stop times:`, e),
        alert(`An unexpected error occurred: ${e.message}`));
    } finally {
      ((q.disabled = !1), (q.textContent = `Submit Sequence Changes`));
    }
  }));
var Z = null;
(D.on(`click`, async (e) => {
  if (e.originalEvent.shiftKey) return;
  let { lat: t, lng: n } = e.latlng;
  (Z && D.removeLayer(Z), (Z = L.marker([t, n]).addTo(D)));
  let r = document.createElement(`div`);
  r.style.minWidth = `180px`;
  let i = document.createElement(`h4`);
  ((i.textContent = `Create New Stop`), (i.style.margin = `0 0 8px 0`));
  let o = document.createElement(`label`);
  ((o.textContent = `Stop ID:`), (o.style.fontSize = `12px`));
  let s = document.createElement(`input`);
  ((s.type = `text`),
    (s.placeholder = `Generating next ID...`),
    (s.disabled = !0),
    (s.style.width = `100%`),
    (s.style.marginBottom = `6px`));
  try {
    ((s.value = await y()), (s.disabled = !1));
  } catch (e) {
    (console.error(`Failed to generate next Stop ID:`, e),
      (s.placeholder = `Error generating ID`));
  }
  let c = document.createElement(`label`);
  ((c.textContent = `Stop Name:`), (c.style.fontSize = `12px`));
  let l = document.createElement(`input`);
  ((l.type = `text`),
    (l.value = `Unnamed stop (${t.toFixed(5)}, ${n.toFixed(5)})`),
    (l.style.width = `100%`),
    (l.style.marginBottom = `10px`));
  try {
    let e = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(t)}&lon=${encodeURIComponent(n)}`,
    );
    if (e.ok) {
      let t = (await e.json()).display_name?.trim();
      t && (l.value = t);
    }
  } catch (e) {
    console.warn(`Reverse geocoding failed; using coordinate fallback:`, e);
  }
  let u = document.createElement(`button`);
  ((u.textContent = `Add Stop`),
    (u.style.width = `100%`),
    (u.style.background = `#10b981`),
    (u.style.color = `white`),
    (u.style.border = `none`),
    (u.style.padding = `6px`),
    (u.style.borderRadius = `4px`),
    (u.style.cursor = `pointer`),
    r.appendChild(i),
    r.appendChild(o),
    r.appendChild(s),
    r.appendChild(c),
    r.appendChild(l),
    r.appendChild(u),
    Z.bindPopup(r).openPopup(),
    u.addEventListener(`click`, async () => {
      let e = s.value.trim(),
        r = l.value.trim();
      if (!e || !r) {
        alert(`Both Stop ID and Stop Name are required!`);
        return;
      }
      if (
        ((u.disabled = !0), (u.textContent = `Saving...`), await g(e, r, t, n))
      ) {
        ((j[e] = { stop_id: e, stop_name: r, stop_lat: t, stop_lon: n }),
          (A[e] = { lat: t, lon: n }));
        let i = L.marker([t, n]);
        O[e] = i;
        let o = document.createElement(`div`);
        o.style.minWidth = `220px`;
        let s = document.createElement(`div`),
          c = document.createElement(`strong`);
        c.textContent = r;
        let l = document.createElement(`br`),
          u = document.createTextNode(`ID: `),
          d = document.createElement(`code`);
        d.textContent = e;
        let f = document.createElement(`br`),
          p = document.createElement(`small`);
        ((p.style.color = `#6b7280`),
          (p.textContent = `${t.toFixed(5)}, ${n.toFixed(5)}`),
          s.appendChild(c),
          s.appendChild(l),
          s.appendChild(u),
          s.appendChild(d),
          s.appendChild(f),
          s.appendChild(p));
        let m = document.createElement(`div`);
        m.style.display = `none`;
        let h = document.createElement(`label`);
        ((h.textContent = `Edit Stop Name:`),
          (h.style.fontSize = `12px`),
          (h.style.fontWeight = `bold`));
        let g = document.createElement(`input`);
        ((g.type = `text`),
          (g.value = r),
          (g.style.width = `100%`),
          (g.style.marginBottom = `6px`),
          (g.style.padding = `4px`));
        let v = document.createElement(`label`);
        ((v.textContent = `Coordinates (Lat, Lon):`),
          (v.style.fontSize = `12px`),
          (v.style.fontWeight = `bold`));
        let y = document.createElement(`input`);
        ((y.type = `text`),
          (y.value = `${t}, ${n}`),
          (y.style.width = `100%`),
          (y.style.marginBottom = `10px`),
          (y.style.padding = `4px`));
        let b = document.createElement(`button`);
        ((b.textContent = `Save Changes`),
          (b.style.width = `100%`),
          (b.style.background = `#10b981`),
          (b.style.color = `white`),
          (b.style.border = `none`),
          (b.style.padding = `4px`),
          (b.style.borderRadius = `4px`),
          (b.style.cursor = `pointer`),
          (b.style.fontWeight = `bold`),
          (b.style.marginBottom = `8px`),
          m.appendChild(h),
          m.appendChild(g),
          m.appendChild(v),
          m.appendChild(y),
          m.appendChild(b));
        let x = document.createElement(`div`);
        ((x.style.display = `flex`),
          (x.style.gap = `6px`),
          (x.style.marginTop = `8px`));
        let S = document.createElement(`button`);
        ((S.textContent = `Update`),
          (S.style.width = `70%`),
          (S.style.background = `#3b82f6`),
          (S.style.color = `white`),
          (S.style.border = `none`),
          (S.style.padding = `6px 8px`),
          (S.style.borderRadius = `4px`),
          (S.style.cursor = `pointer`),
          (S.style.fontWeight = `bold`));
        let C = document.createElement(`button`);
        ((C.textContent = `Delete`),
          (C.style.width = `30%`),
          (C.style.background = `#ef4444`),
          (C.style.color = `white`),
          (C.style.border = `none`),
          (C.style.padding = `6px 4px`),
          (C.style.borderRadius = `4px`),
          (C.style.cursor = `pointer`),
          (C.style.fontWeight = `bold`),
          (C.style.fontSize = `11px`),
          x.appendChild(S),
          x.appendChild(C),
          o.appendChild(s),
          o.appendChild(m),
          o.appendChild(x),
          i.bindPopup(o));
        let w = null;
        (i.on(`dragend`, async () => {
          let t = i.getLatLng();
          y.value = `${t.lat.toFixed(6)}, ${t.lng.toFixed(6)}`;
          let n = { lat: j[e].stop_lat, lon: j[e].stop_lon };
          (await _(e, r, t.lat, t.lng))
            ? ((j[e].stop_lat = t.lat),
              (j[e].stop_lon = t.lng),
              (A[e] = { lat: t.lat, lon: t.lng }),
              (p.textContent = `${t.lat.toFixed(5)}, ${t.lng.toFixed(5)}`),
              P())
            : (i.setLatLng([n.lat, n.lon]), (y.value = `${n.lat}, ${n.lon}`));
        }),
          i.on(`click`, () => Be(e)),
          k.addLayer(i),
          S.addEventListener(`click`, () => {
            if (m.style.display === `none`) {
              let e = i.getLatLng();
              ((w = { lat: e.lat, lon: e.lng }),
                i.dragging.enable(),
                (s.style.display = `none`),
                (m.style.display = `block`),
                (S.textContent = `Cancel`),
                (S.style.background = `#6b7280`),
                g.focus());
            } else
              (i.dragging.disable(),
                i.setLatLng([w.lat, w.lon]),
                (y.value = `${w.lat}, ${w.lon}`),
                (s.style.display = `block`),
                (m.style.display = `none`),
                (S.textContent = `Update`),
                (S.style.background = `#3b82f6`));
          }),
          b.addEventListener(`click`, async () => {
            let t = g.value.trim(),
              n = y.value.trim();
            if (!t) {
              alert(`Stop Name cannot be left blank!`);
              return;
            }
            let r = n.split(`,`);
            if (r.length < 2) {
              alert(`Coordinates must be separated by a comma (e.g. lat, lon)`);
              return;
            }
            let a = parseFloat(r[0].trim()),
              o = parseFloat(r[1].trim()),
              l = be(t, a, o);
            if (!l.valid) {
              alert(l.error);
              return;
            }
            if (isNaN(a) || isNaN(o)) {
              alert(`Invalid coordinate format.`);
              return;
            }
            ((b.disabled = !0),
              (b.textContent = `Updating...`),
              (await _(e, t, a, o))
                ? ((A[e] = { lat: a, lon: o }),
                  (c.textContent = t),
                  (p.textContent = `${a.toFixed(5)}, ${o.toFixed(5)}`),
                  i.setLatLng([a, o]),
                  i.dragging.disable(),
                  (s.style.display = `block`),
                  (m.style.display = `none`),
                  (S.textContent = `Update`),
                  (S.style.background = `#3b82f6`),
                  i.closePopup(),
                  P())
                : ((b.disabled = !1), (b.textContent = `Save Changes`)));
          }),
          C.addEventListener(`click`, async () => {
            (await a(
              `Are you sure you want to permanently delete stop "${r}" (${e})?`,
              { title: `Delete stop`, type: `warning`, confirmText: `Delete` },
            )) &&
              ((C.disabled = !0),
              (C.textContent = `...`),
              (await ee(e))
                ? (k.removeLayer(i),
                  delete O[e],
                  A[e] && delete A[e],
                  alert(`Stop "${r}" was successfully deleted.`),
                  P())
                : ((C.disabled = !1), (C.textContent = `Delete`)));
          }),
          i.on(`contextmenu`, (e) => {
            (L.DomEvent.stopPropagation(e),
              i.openPopup(),
              m.style.display === `none` && S.click(),
              y.focus(),
              y.select());
          }),
          D.closePopup(),
          D.removeLayer(Z),
          (Z = null),
          alert(
            `Stop "${r}" saved successfully! You can now use "${e}" in your sequences.`,
          ),
          P());
      } else ((u.disabled = !1), (u.textContent = `Add Stop`));
    }));
}),
  D.on(`popupclose`, () => {
    Z &&= (D.removeLayer(Z), null);
  }));
var Q = null,
  $ = null;
(D.on(`mousedown`, (e) => {
  e.originalEvent.shiftKey &&
    (D.dragging.disable(),
    ($ = e.latlng),
    (Q = L.rectangle([$, $], {
      color: `#ef4444`,
      weight: 2,
      fillColor: `#f87171`,
      fillOpacity: 0.3,
      dashArray: `5, 5`,
    }).addTo(D)));
}),
  D.on(`mousemove`, (e) => {
    !Q || !$ || Q.setBounds([$, e.latlng]);
  }),
  D.on(`mouseup`, async () => {
    if (!Q) return;
    let e = Q.getBounds();
    D.dragging.enable();
    let t = [];
    for (let n in A) {
      let r = A[n],
        i = L.latLng(r.lat, r.lon);
      e.contains(i) && t.push(n);
    }
    if ((D.removeLayer(Q), (Q = null), ($ = null), t.length === 0)) {
      alert(`No stops were found within the selected box area.`);
      return;
    }
    (await a(
      `MASS DELETE ACTION:\nYou have highlighted ${t.length} stops inside the bounding region.\n\nAre you sure you want to permanently delete ALL of them from your Supabase instance?`,
      {
        title: `Mass delete stops`,
        type: `warning`,
        confirmText: `Delete all`,
      },
    )) &&
      (await v(t)) &&
      (t.forEach((e) => {
        let t = O[e];
        (t && (k.removeLayer(t), delete O[e]), delete A[e]);
      }),
      alert(`Successfully batch deleted ${t.length} stops.`),
      P());
  }),
  D.on(`contextmenu`, (e) => {
    let { lat: t, lng: n } = e.latlng;
    L.popup()
      .setLatLng(e.latlng)
      .setContent(`${t.toFixed(5)}, ${n.toFixed(5)}`)
      .openOn(D);
  }));
