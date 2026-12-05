// node_modules/.pnpm/@vue+shared@3.5.46/node_modules/@vue/shared/dist/shared.esm-bundler.js
// @__NO_SIDE_EFFECTS__
function e(e) {
	let t = /* @__PURE__ */ Object.create(null);
	for (let n of e.split(",")) t[n] = 1;
	return (e) => e in t;
}
var t = {}, n = [], r = () => {}, i = () => !1, a = (e) => e.charCodeAt(0) === 111 && e.charCodeAt(1) === 110 && (e.charCodeAt(2) > 122 || e.charCodeAt(2) < 97), o = (e) => e.startsWith("onUpdate:"), s = Object.assign, c = (e, t) => {
	let n = e.indexOf(t);
	n > -1 && e.splice(n, 1);
}, l = Object.prototype.hasOwnProperty, u = (e, t) => l.call(e, t), d = Array.isArray, f = (e) => x(e) === "[object Map]", p = (e) => x(e) === "[object Set]", m = (e) => x(e) === "[object Date]", h = (e) => typeof e == "function", g = (e) => typeof e == "string", _ = (e) => typeof e == "symbol", v = (e) => typeof e == "object" && !!e, y = (e) => (v(e) || h(e)) && h(e.then) && h(e.catch), b = Object.prototype.toString, x = (e) => b.call(e), S = (e) => x(e).slice(8, -1), C = (e) => x(e) === "[object Object]", w = (e) => g(e) && e !== "NaN" && e[0] !== "-" && "" + parseInt(e, 10) === e, ee = /* @__PURE__ */ e(",key,ref,ref_for,ref_key,onVnodeBeforeMount,onVnodeMounted,onVnodeBeforeUpdate,onVnodeUpdated,onVnodeBeforeUnmount,onVnodeUnmounted"), te = 1e4, ne = (e) => {
	let t = /* @__PURE__ */ Object.create(null), n = 0;
	return ((r) => {
		let i = t[r];
		return i === void 0 ? (++n > te && (t = /* @__PURE__ */ Object.create(null), n = 1), t[r] = e(r)) : i;
	});
}, re = /-\w/g, T = /* @__PURE__ */ ne((e) => e.replace(re, (e) => e.slice(1).toUpperCase())), ie = /\B([A-Z])/g, E = /* @__PURE__ */ ne((e) => e.replace(ie, "-$1").toLowerCase()), ae = /* @__PURE__ */ ne((e) => e.charAt(0).toUpperCase() + e.slice(1)), oe = /* @__PURE__ */ ne((e) => e ? `on${ae(e)}` : ""), D = (e, t) => !Object.is(e, t), O = (e, ...t) => {
	for (let n = 0; n < e.length; n++) e[n](...t);
}, se = (e, t, n, r = !1) => {
	Object.defineProperty(e, t, {
		configurable: !0,
		enumerable: !1,
		writable: r,
		value: n
	});
}, ce = (e) => {
	let t = parseFloat(e);
	return isNaN(t) ? e : t;
}, le, ue = () => le ||= typeof globalThis < "u" ? globalThis : typeof self < "u" ? self : typeof window < "u" ? window : typeof global < "u" ? global : {};
function de(e) {
	if (d(e)) {
		let t = {};
		for (let n = 0; n < e.length; n++) {
			let r = e[n], i = g(r) ? he(r) : de(r);
			if (i) for (let e in i) t[e] = i[e];
		}
		return t;
	}
	if (g(e) || v(e)) return e;
}
var fe = /;(?![^(]*\))/g, pe = /:([^]+)/, me = /"(?:[^"\\]|\\[^])*"|'(?:[^'\\]|\\[^])*'|\\[^]|\/\*[^]*?\*\//g;
function he(e) {
	let t = {};
	return e.replace(me, (e) => e.startsWith("/*") ? "" : e).split(fe).forEach((e) => {
		if (e) {
			let n = e.split(pe);
			n.length > 1 && (t[n[0].trim()] = n[1].trim());
		}
	}), t;
}
function k(e) {
	let t = "";
	if (g(e)) t = e;
	else if (d(e)) for (let n = 0; n < e.length; n++) {
		let r = k(e[n]);
		r && (t += r + " ");
	}
	else if (v(e)) for (let n in e) e[n] && (t += n + " ");
	return t.trim();
}
var ge = "itemscope,allowfullscreen,disablepictureinpicture,disableremoteplayback,formnovalidate,ismap,nomodule,novalidate,playsinline,readonly", _e = /* @__PURE__ */ e(ge);
ge + "";
function ve(e) {
	return !!e || e === "";
}
function ye(e, t, n) {
	if (e.length !== t.length) return !1;
	let r = !0;
	for (let i = 0; r && i < e.length; i++) r = Ce(e[i], t[i], n);
	return r;
}
function be(e, t, n) {
	if (e.size !== t.size) return !1;
	let r = Array.from(t), i = new Uint8Array(r.length);
	for (let t of e) {
		let e = -1;
		for (let a = 0; a < r.length; a++) if (!i[a] && Ce(t, r[a], n)) {
			e = a;
			break;
		}
		if (e < 0) return !1;
		i[e] = 1;
	}
	return !0;
}
function xe(e, t, n) {
	let r = f(e), i = f(t);
	if (r || i || (r = p(e), i = p(t), r || i)) return r && i ? be(e, t, n) : !1;
	if (Object.keys(e).length !== Object.keys(t).length) return !1;
	for (let r in e) {
		let i = u(e, r), a = u(t, r);
		if (i && !a || !i && a || !Ce(e[r], t[r], n)) return !1;
	}
	return we(e) === we(t);
}
function Se(e, t, n, r) {
	n ||= [/* @__PURE__ */ new Map(), /* @__PURE__ */ new Map()];
	let [i, a] = n;
	if (i.has(e) || a.has(t)) return i.get(e) === t && a.get(t) === e;
	i.set(e, t), a.set(t, e);
	let o = r(e, t, n);
	return i.delete(e), a.delete(t), o;
}
function Ce(e, t, n) {
	if (e === t) return !0;
	let r = m(e), i = m(t);
	return r || i ? r && i ? e.getTime() === t.getTime() : !1 : (r = _(e), i = _(t), r || i ? e === t : (r = d(e), i = d(t), r || i ? r && i ? Se(e, t, n, ye) : !1 : (r = v(e), i = v(t), r || i ? !r || !i ? !1 : Se(e, t, n, xe) : String(e) === String(t))));
}
function we(e) {
	return Object.getPrototypeOf(e) === null && e[Symbol.toPrimitive] == null && typeof e.toString != "function" && typeof e.valueOf != "function" ? x(e) : String(e);
}
var Te = (e) => !!(e && e.__v_isRef === !0), A = (e) => g(e) ? e : e == null ? "" : d(e) || v(e) && (e.toString === b || !h(e.toString)) ? Te(e) ? A(e.value) : JSON.stringify(e, Ee, 2) : String(e), Ee = (e, t) => Te(t) ? Ee(e, t.value) : f(t) ? { [`Map(${t.size})`]: [...t.entries()].reduce((e, [t, n], r) => (e[De(t, r) + " =>"] = n, e), {}) } : p(t) ? { [`Set(${t.size})`]: [...t.values()].map((e) => De(e)) } : _(t) ? De(t) : v(t) && !d(t) && !C(t) ? String(t) : t, De = (e, t = "") => _(e) ? `Symbol(${e.description ?? t})` : e, j, Oe = class {
	constructor(e = !1) {
		this.detached = e, this._active = !0, this._on = 0, this.effects = [], this.cleanups = [], this._isPaused = !1, this._warnOnRun = !0, this.__v_skip = !0, !e && j && (j.active ? (this.parent = j, this.index = (j.scopes || (j.scopes = [])).push(this) - 1) : (this._active = !1, this._warnOnRun = !1));
	}
	get active() {
		return this._active;
	}
	pause() {
		if (this._active) {
			this._isPaused = !0;
			let e, t;
			if (this.scopes) {
				let n = this.scopes.slice();
				for (e = 0, t = n.length; e < t; e++) n[e].pause();
			}
			for (e = 0, t = this.effects.length; e < t; e++) this.effects[e].pause();
		}
	}
	resume() {
		if (this._active && this._isPaused) {
			this._isPaused = !1;
			let e, t;
			if (this.scopes) {
				let n = this.scopes.slice();
				for (e = 0, t = n.length; e < t; e++) n[e].resume();
			}
			let n = this.effects.slice();
			for (e = 0, t = n.length; e < t; e++) n[e].resume();
		}
	}
	run(e) {
		if (this._active) {
			let t = j;
			try {
				return j = this, e();
			} finally {
				j = t;
			}
		}
	}
	on() {
		++this._on === 1 && (this.prevScope = j, j = this);
	}
	off() {
		if (this._on > 0 && --this._on === 0) {
			if (j === this) j = this.prevScope;
			else {
				let e = j;
				for (; e;) {
					if (e.prevScope === this) {
						e.prevScope = this.prevScope;
						break;
					}
					e = e.prevScope;
				}
			}
			this.prevScope = void 0;
		}
	}
	stop(e) {
		if (this._active) {
			this._active = !1;
			let t, n;
			for (t = 0, n = this.effects.length; t < n; t++) this.effects[t].stop();
			for (this.effects.length = 0, t = 0, n = this.cleanups.length; t < n; t++) this.cleanups[t]();
			if (this.cleanups.length = 0, this.scopes) {
				let e = this.scopes.slice();
				for (t = 0, n = e.length; t < n; t++) e[t].stop(!0);
				this.scopes.length = 0;
			}
			if (!this.detached && this.parent && !e) {
				let e = this.parent.scopes.pop();
				e && e !== this && (this.parent.scopes[this.index] = e, e.index = this.index);
			}
			this.parent = void 0;
		}
	}
};
function ke() {
	return j;
}
var M, Ae = /* @__PURE__ */ new WeakSet(), je = class {
	constructor(e) {
		this.fn = e, this.deps = void 0, this.depsTail = void 0, this.flags = 5, this.next = void 0, this.cleanup = void 0, this.scheduler = void 0, j && (j.active ? j.effects.push(this) : this.flags &= -2);
	}
	pause() {
		this.flags |= 64;
	}
	resume() {
		this.flags & 64 && (this.flags &= -65, Ae.has(this) && (Ae.delete(this), this.trigger()));
	}
	notify() {
		this.flags & 2 && !(this.flags & 32) || this.flags & 8 || Fe(this);
	}
	run() {
		if (!(this.flags & 1)) return this.fn();
		this.flags |= 2, qe(this), Re(this);
		let e = M, t = N;
		M = this, N = !0;
		try {
			return this.fn();
		} finally {
			ze(this), M = e, N = t, this.flags &= -3;
		}
	}
	stop() {
		if (this.flags & 1) {
			for (let e = this.deps; e; e = e.nextDep) He(e);
			this.deps = this.depsTail = void 0, qe(this), this.onStop && this.onStop(), this.flags &= -2;
		}
	}
	trigger() {
		this.flags & 64 ? Ae.add(this) : this.scheduler ? this.scheduler() : this.runIfDirty();
	}
	runIfDirty() {
		Be(this) && this.run();
	}
	get dirty() {
		return Be(this);
	}
}, Me = 0, Ne, Pe;
function Fe(e, t = !1) {
	e.flags |= 8, t ? (e.next = Pe, Pe = e) : (e.next = Ne, Ne = e);
}
function Ie() {
	Me++;
}
function Le() {
	if (--Me > 0) return;
	if (Pe) {
		let e = Pe;
		for (Pe = void 0; e;) {
			let t = e.next;
			e.next = void 0, e.flags &= -9, e = t;
		}
	}
	let e;
	for (; Ne;) {
		let t = Ne;
		for (Ne = void 0; t;) {
			let n = t.next;
			if (t.next = void 0, t.flags &= -9, t.flags & 1) try {
				t.trigger();
			} catch (t) {
				e ||= t;
			}
			t = n;
		}
	}
	if (e) throw e;
}
function Re(e) {
	for (let t = e.deps; t; t = t.nextDep) t.version = -1, t.prevActiveLink = t.dep.activeLink, t.dep.activeLink = t;
}
function ze(e) {
	let t, n = e.depsTail, r = n;
	for (; r;) {
		let e = r.prevDep;
		r.version === -1 ? (r === n && (n = e), He(r), Ue(r)) : t = r, r.dep.activeLink = r.prevActiveLink, r.prevActiveLink = void 0, r = e;
	}
	e.deps = t, e.depsTail = n;
}
function Be(e) {
	for (let t = e.deps; t; t = t.nextDep) if (t.dep.version !== t.version || t.dep.computed && (Ve(t.dep.computed) || t.dep.version !== t.version)) return !0;
	return !!e._dirty;
}
function Ve(e) {
	if (e.flags & 4 && !(e.flags & 16) || (e.flags &= -17, e.globalVersion === Je) || (e.globalVersion = Je, !e.isSSR && e.flags & 128 && (!e.deps && !e._dirty || !Be(e)))) return;
	e.flags |= 2;
	let t = e.dep, n = M, r = N;
	M = e, N = !0;
	try {
		Re(e);
		let n = e.fn(e._value);
		(t.version === 0 || D(n, e._value)) && (e.flags |= 128, e._value = n, t.version++);
	} catch (e) {
		throw t.version++, e;
	} finally {
		M = n, N = r, ze(e), e.flags &= -3;
	}
}
function He(e, t = !1) {
	let { dep: n, prevSub: r, nextSub: i } = e;
	if (r && (r.nextSub = i, e.prevSub = void 0), i && (i.prevSub = r, e.nextSub = void 0), n.subs === e && (n.subs = r, !r && n.computed)) {
		n.computed.flags &= -5;
		for (let e = n.computed.deps; e; e = e.nextDep) He(e, !0);
	}
	!t && !--n.sc && n.map && n.map.delete(n.key);
}
function Ue(e) {
	let { prevDep: t, nextDep: n } = e;
	t && (t.nextDep = n, e.prevDep = void 0), n && (n.prevDep = t, e.nextDep = void 0);
}
var N = !0, We = [];
function Ge() {
	We.push(N), N = !1;
}
function Ke() {
	let e = We.pop();
	N = e === void 0 || e;
}
function qe(e) {
	let { cleanup: t } = e;
	if (e.cleanup = void 0, t) {
		let e = M;
		M = void 0;
		try {
			t();
		} finally {
			M = e;
		}
	}
}
var Je = 0, Ye = class {
	constructor(e, t) {
		this.sub = e, this.dep = t, this.version = t.version, this.nextDep = this.prevDep = this.nextSub = this.prevSub = this.prevActiveLink = void 0;
	}
}, Xe = class {
	constructor(e) {
		this.computed = e, this.version = 0, this.activeLink = void 0, this.subs = void 0, this.map = void 0, this.key = void 0, this.sc = 0, this.__v_skip = !0;
	}
	track(e) {
		if (!M || !N || M === this.computed) return;
		let t = this.activeLink;
		if (t === void 0 || t.sub !== M) t = this.activeLink = new Ye(M, this), M.deps ? (t.prevDep = M.depsTail, M.depsTail.nextDep = t, M.depsTail = t) : M.deps = M.depsTail = t, Ze(t);
		else if (t.version === -1 && (t.version = this.version, t.nextDep)) {
			let e = t.nextDep;
			e.prevDep = t.prevDep, t.prevDep && (t.prevDep.nextDep = e), t.prevDep = M.depsTail, t.nextDep = void 0, M.depsTail.nextDep = t, M.depsTail = t, M.deps === t && (M.deps = e);
		}
		return t;
	}
	trigger(e) {
		this.version++, Je++, this.notify(e);
	}
	notify(e) {
		Ie();
		try {
			for (let e = this.subs; e; e = e.prevSub) e.sub.notify() && e.sub.dep.notify();
		} finally {
			Le();
		}
	}
};
function Ze(e) {
	if (e.dep.sc++, e.sub.flags & 4) {
		let t = e.dep.computed;
		if (t && !e.dep.subs) {
			t.flags |= 20;
			for (let e = t.deps; e; e = e.nextDep) Ze(e);
		}
		let n = e.dep.subs;
		n !== e && (e.prevSub = n, n && (n.nextSub = e)), e.dep.subs = e;
	}
}
var Qe = /* @__PURE__ */ new WeakMap(), $e = /* @__PURE__ */ Symbol(""), et = /* @__PURE__ */ Symbol(""), tt = /* @__PURE__ */ Symbol("");
function P(e, t, n) {
	if (N && M) {
		let t = Qe.get(e);
		t || Qe.set(e, t = /* @__PURE__ */ new Map());
		let r = t.get(n);
		r || (t.set(n, r = new Xe()), r.map = t, r.key = n), r.track();
	}
}
function nt(e, t, n, r, i, a) {
	let o = Qe.get(e);
	if (!o) {
		Je++;
		return;
	}
	let s = (e) => {
		e && e.trigger();
	};
	if (Ie(), t === "clear") o.forEach(s);
	else {
		let i = d(e), a = i && w(n);
		if (i && n === "length") {
			let e = Number(r);
			o.forEach((t, n) => {
				(n === "length" || n === tt || !_(n) && n >= e) && s(t);
			});
		} else switch ((n !== void 0 || o.has(void 0)) && s(o.get(n)), a && s(o.get(tt)), t) {
			case "add":
				i ? a && s(o.get("length")) : (s(o.get($e)), f(e) && s(o.get(et)));
				break;
			case "delete":
				i || (s(o.get($e)), f(e) && s(o.get(et)));
				break;
			case "set": f(e) && s(o.get($e));
		}
	}
	Le();
}
function rt(e) {
	let t = /* @__PURE__ */ I(e);
	return t === e || (P(t, "iterate", tt), /* @__PURE__ */ F(e)) ? t : /* @__PURE__ */ Ht(e) ? /* @__PURE__ */ Vt(e) ? t.map((e) => Gt(L(e))) : t.map(Gt) : t.map(L);
}
function it(e) {
	return P(e = /* @__PURE__ */ I(e), "iterate", tt), e;
}
function at(e, t) {
	return /* @__PURE__ */ Ht(e) ? Gt(/* @__PURE__ */ Vt(e) ? L(t) : t) : L(t);
}
var ot = {
	__proto__: null,
	[Symbol.iterator]() {
		return st(this, Symbol.iterator, (e) => at(this, e));
	},
	concat(...e) {
		return rt(this).concat(...e.map((e) => d(e) ? rt(e) : e));
	},
	entries() {
		return st(this, "entries", (e) => (e[1] = at(this, e[1]), e));
	},
	every(e, t) {
		return ut(this, "every", e, t, void 0, arguments);
	},
	filter(e, t) {
		return ut(this, "filter", e, t, (e) => e.map((e) => at(this, e)), arguments);
	},
	find(e, t) {
		return ut(this, "find", e, t, (e) => at(this, e), arguments);
	},
	findIndex(e, t) {
		return ut(this, "findIndex", e, t, void 0, arguments);
	},
	findLast(e, t) {
		return ut(this, "findLast", e, t, (e) => at(this, e), arguments);
	},
	findLastIndex(e, t) {
		return ut(this, "findLastIndex", e, t, void 0, arguments);
	},
	forEach(e, t) {
		return ut(this, "forEach", e, t, void 0, arguments);
	},
	includes(...e) {
		return ft(this, "includes", e);
	},
	indexOf(...e) {
		return ft(this, "indexOf", e);
	},
	join(e) {
		return rt(this).join(e);
	},
	lastIndexOf(...e) {
		return ft(this, "lastIndexOf", e);
	},
	map(e, t) {
		return ut(this, "map", e, t, void 0, arguments);
	},
	pop() {
		return pt(this, "pop");
	},
	push(...e) {
		return pt(this, "push", e);
	},
	reduce(e, ...t) {
		return dt(this, "reduce", e, t);
	},
	reduceRight(e, ...t) {
		return dt(this, "reduceRight", e, t);
	},
	shift() {
		return pt(this, "shift");
	},
	some(e, t) {
		return ut(this, "some", e, t, void 0, arguments);
	},
	splice(...e) {
		return pt(this, "splice", e);
	},
	toReversed() {
		return rt(this).toReversed();
	},
	toSorted(e) {
		return rt(this).toSorted(e);
	},
	toSpliced(...e) {
		return rt(this).toSpliced(...e);
	},
	unshift(...e) {
		return pt(this, "unshift", e);
	},
	values() {
		return st(this, "values", (e) => at(this, e));
	}
};
function st(e, t, n) {
	let r = it(e), i = r[t], a = i.call(r);
	if (r !== e && !/* @__PURE__ */ F(e)) {
		if (a[Symbol.toStringTag] === "Array Iterator") {
			let e = Object.create(Object.getPrototypeOf(a));
			return e.next = () => ct(a.next(), n), i !== lt[t] && Object.defineProperties(e, {
				return: { get() {
					let e = a.return;
					return typeof e == "function" ? e.bind(a) : e;
				} },
				throw: { get() {
					let e = a.throw;
					return typeof e == "function" ? e.bind(a) : e;
				} }
			}), e;
		}
		a._next = a.next, a.next = () => ct(a._next(), n);
	}
	return a;
}
function ct(e, t) {
	return e.done || (e.value = t(e.value)), e;
}
var lt = Array.prototype;
function ut(e, t, n, r, i, a) {
	let o = it(e), s = o !== e && !/* @__PURE__ */ F(e), c = o[t];
	if (c !== lt[t]) {
		let t = c.apply(e, a);
		return s ? L(t) : t;
	}
	let l = n;
	o !== e && (s ? l = function(t, r) {
		return n.call(this, at(e, t), r, e);
	} : n.length > 2 && (l = function(t, r) {
		return n.call(this, t, r, e);
	}));
	let u = c.call(o, l, r);
	return s && i ? i(u) : u;
}
function dt(e, t, n, r) {
	let i = it(e), a = i !== e && !/* @__PURE__ */ F(e), o = n, s = !1;
	i !== e && (a ? (s = r.length === 0, o = function(t, r, i) {
		return s && (s = !1, t = at(e, t)), n.call(this, t, at(e, r), i, e);
	}) : n.length > 3 && (o = function(t, r, i) {
		return n.call(this, t, r, i, e);
	}));
	let c = i[t](o, ...r);
	return s ? at(e, c) : c;
}
function ft(e, t, n) {
	let r = /* @__PURE__ */ I(e);
	P(r, "iterate", tt);
	let i = r[t](...n);
	return (i === -1 || i === !1) && /* @__PURE__ */ Ut(n[0]) ? (n[0] = /* @__PURE__ */ I(n[0]), r[t](...n)) : i;
}
function pt(e, t, n = []) {
	Ge(), Ie();
	let r = (/* @__PURE__ */ I(e))[t].apply(e, n);
	return Le(), Ke(), r;
}
var mt = /* @__PURE__ */ e("__proto__,__v_isRef,__isVue"), ht = /* @__PURE__ */ new Set(/* @__PURE__ */ Object.getOwnPropertyNames(Symbol).filter((e) => e !== "arguments" && e !== "caller").map((e) => Symbol[e]).filter(_));
function gt(e) {
	_(e) || (e = String(e));
	let t = /* @__PURE__ */ I(this);
	return P(t, "has", e), t.hasOwnProperty(e);
}
var _t = class {
	constructor(e = !1, t = !1) {
		this._isReadonly = e, this._isShallow = t;
	}
	get(e, t, n) {
		if (t === "__v_skip") return e.__v_skip;
		let r = this._isReadonly, i = this._isShallow;
		if (t === "__v_isReactive") return !r;
		if (t === "__v_isReadonly") return r;
		if (t === "__v_isShallow") return i;
		if (t === "__v_raw") return n === (r ? i ? Ft : Pt : i ? Nt : Mt).get(e) || Object.getPrototypeOf(e) === Object.getPrototypeOf(n) ? e : void 0;
		let a = d(e);
		if (!r) {
			let e;
			if (a && (e = ot[t])) return e;
			if (t === "hasOwnProperty") return gt;
		}
		let o = Reflect.get(e, t, /* @__PURE__ */ R(e) ? e : n);
		if ((_(t) ? ht.has(t) : mt(t)) || (r || P(e, "get", t), i)) return o;
		if (/* @__PURE__ */ R(o)) {
			let e = a && w(t) ? o : o.value;
			return r && v(e) ? /* @__PURE__ */ zt(e) : e;
		}
		return v(o) ? r ? /* @__PURE__ */ zt(o) : /* @__PURE__ */ Lt(o) : o;
	}
}, vt = class extends _t {
	constructor(e = !1) {
		super(!1, e);
	}
	set(e, t, n, r) {
		let i = e[t], a = d(e) && w(t);
		if (!this._isShallow) {
			let e = /* @__PURE__ */ Ht(i);
			if (!/* @__PURE__ */ F(n) && !/* @__PURE__ */ Ht(n) && (i = /* @__PURE__ */ I(i), n = /* @__PURE__ */ I(n)), !a && /* @__PURE__ */ R(i) && !/* @__PURE__ */ R(n)) return e || (i.value = n), !0;
		}
		let o = a ? Number(t) < e.length : u(e, t), s = Reflect.set(e, t, n, /* @__PURE__ */ R(e) ? e : r);
		return e === /* @__PURE__ */ I(r) && s && (o ? D(n, i) && nt(e, "set", t, n, i) : nt(e, "add", t, n)), s;
	}
	deleteProperty(e, t) {
		let n = u(e, t), r = e[t], i = Reflect.deleteProperty(e, t);
		return i && n && nt(e, "delete", t, void 0, r), i;
	}
	has(e, t) {
		let n = Reflect.has(e, t);
		return _(t) && ht.has(t) || P(e, "has", t), n;
	}
	ownKeys(e) {
		return P(e, "iterate", d(e) ? "length" : $e), Reflect.ownKeys(e);
	}
}, yt = class extends _t {
	constructor(e = !1) {
		super(!0, e);
	}
	set(e, t) {
		return !0;
	}
	deleteProperty(e, t) {
		return !0;
	}
}, bt = /* @__PURE__ */ new vt(), xt = /* @__PURE__ */ new yt(), St = /* @__PURE__ */ new vt(!0), Ct = (e) => e, wt = (e) => Reflect.getPrototypeOf(e);
function Tt(e, t, n) {
	return function(...r) {
		let i = this.__v_raw, a = /* @__PURE__ */ I(i), o = f(a), c = e === "entries" || e === Symbol.iterator && o, l = e === "keys" && o, u = i[e](...r), d = n ? Ct : t ? Gt : L;
		return !t && P(a, "iterate", l ? et : $e), s(Object.create(u), { next() {
			let { value: e, done: t } = u.next();
			return t ? {
				value: e,
				done: t
			} : {
				value: c ? [d(e[0]), d(e[1])] : d(e),
				done: t
			};
		} });
	};
}
function Et(e) {
	return function(...t) {
		return e === "delete" ? !1 : e === "clear" ? void 0 : this;
	};
}
function Dt(e, t) {
	let n = {
		get(n) {
			let r = this.__v_raw, i = /* @__PURE__ */ I(r), a = /* @__PURE__ */ I(n);
			e || (D(n, a) && P(i, "get", n), P(i, "get", a));
			let { has: o } = wt(i), s = t ? Ct : e ? Gt : L;
			if (o.call(i, n)) return s(r.get(n));
			if (o.call(i, a)) return s(r.get(a));
			r !== i && r.get(n);
		},
		get size() {
			let t = this.__v_raw;
			return !e && P(/* @__PURE__ */ I(t), "iterate", $e), t.size;
		},
		has(t) {
			let n = this.__v_raw, r = /* @__PURE__ */ I(n), i = /* @__PURE__ */ I(t);
			return e || (D(t, i) && P(r, "has", t), P(r, "has", i)), t === i ? n.has(t) : n.has(t) || n.has(i);
		},
		forEach(n, r) {
			let i = this, a = i.__v_raw, o = /* @__PURE__ */ I(a), s = t ? Ct : e ? Gt : L;
			return !e && P(o, "iterate", $e), a.forEach((e, t) => n.call(r, s(e), s(t), i));
		}
	};
	return s(n, e ? {
		add: Et("add"),
		set: Et("set"),
		delete: Et("delete"),
		clear: Et("clear")
	} : {
		add(e) {
			let n = /* @__PURE__ */ I(this), r = wt(n), i = /* @__PURE__ */ I(e), a = !t && !/* @__PURE__ */ F(e) && !/* @__PURE__ */ Ht(e) ? i : e;
			return r.has.call(n, a) || D(e, a) && r.has.call(n, e) || D(i, a) && r.has.call(n, i) || (n.add(a), nt(n, "add", a, a)), this;
		},
		set(e, n) {
			t || /* @__PURE__ */ F(n) || /* @__PURE__ */ Ht(n) || (n = /* @__PURE__ */ I(n));
			let r = /* @__PURE__ */ I(this), { has: i, get: a } = wt(r), o = i.call(r, e);
			o ||= (e = /* @__PURE__ */ I(e), i.call(r, e));
			let s = a.call(r, e);
			return r.set(e, n), o ? D(n, s) && nt(r, "set", e, n, s) : nt(r, "add", e, n), this;
		},
		delete(e) {
			let t = /* @__PURE__ */ I(this), { has: n, get: r } = wt(t), i = n.call(t, e);
			i ||= (e = /* @__PURE__ */ I(e), n.call(t, e));
			let a = r ? r.call(t, e) : void 0, o = t.delete(e);
			return i && nt(t, "delete", e, void 0, a), o;
		},
		clear() {
			let e = /* @__PURE__ */ I(this), t = e.size !== 0, n = e.clear();
			return t && nt(e, "clear", void 0, void 0, void 0), n;
		}
	}), [
		"keys",
		"values",
		"entries",
		Symbol.iterator
	].forEach((r) => {
		n[r] = Tt(r, e, t);
	}), n;
}
function Ot(e, t) {
	let n = Dt(e, t);
	return (r, i, a) => i === "__v_isReactive" ? !e : i === "__v_isReadonly" ? e : i === "__v_isShallow" ? t : i === "__v_raw" ? r : Reflect.get(u(n, i) && i in r ? n : r, i, a);
}
var kt = { get: /* @__PURE__ */ Ot(!1, !1) }, At = { get: /* @__PURE__ */ Ot(!1, !0) }, jt = { get: /* @__PURE__ */ Ot(!0, !1) }, Mt = /* @__PURE__ */ new WeakMap(), Nt = /* @__PURE__ */ new WeakMap(), Pt = /* @__PURE__ */ new WeakMap(), Ft = /* @__PURE__ */ new WeakMap();
function It(e) {
	switch (e) {
		case "Object":
		case "Array": return 1;
		case "Map":
		case "Set":
		case "WeakMap":
		case "WeakSet": return 2;
		default: return 0;
	}
}
// @__NO_SIDE_EFFECTS__
function Lt(e) {
	return /* @__PURE__ */ Ht(e) ? e : Bt(e, !1, bt, kt, Mt);
}
// @__NO_SIDE_EFFECTS__
function Rt(e) {
	return Bt(e, !1, St, At, Nt);
}
// @__NO_SIDE_EFFECTS__
function zt(e) {
	return Bt(e, !0, xt, jt, Pt);
}
function Bt(e, t, n, r, i) {
	if (!v(e) || e.__v_raw && !(t && e.__v_isReactive) || e.__v_skip || !Object.isExtensible(e)) return e;
	let a = i.get(e);
	if (a) return a;
	let o = It(S(e));
	if (o === 0) return e;
	let s = new Proxy(e, o === 2 ? r : n);
	return i.set(e, s), s;
}
// @__NO_SIDE_EFFECTS__
function Vt(e) {
	return /* @__PURE__ */ Ht(e) ? /* @__PURE__ */ Vt(e.__v_raw) : !!(e && e.__v_isReactive);
}
// @__NO_SIDE_EFFECTS__
function Ht(e) {
	return !!(e && e.__v_isReadonly);
}
// @__NO_SIDE_EFFECTS__
function F(e) {
	return !!(e && e.__v_isShallow);
}
// @__NO_SIDE_EFFECTS__
function Ut(e) {
	return e ? !!e.__v_raw : !1;
}
// @__NO_SIDE_EFFECTS__
function I(e) {
	let t = e && e.__v_raw;
	return t ? /* @__PURE__ */ I(t) : e;
}
function Wt(e) {
	return !u(e, "__v_skip") && Object.isExtensible(e) && se(e, "__v_skip", !0), e;
}
var L = (e) => v(e) ? /* @__PURE__ */ Lt(e) : e, Gt = (e) => v(e) ? /* @__PURE__ */ zt(e) : e;
// @__NO_SIDE_EFFECTS__
function R(e) {
	return e ? e.__v_isRef === !0 : !1;
}
// @__NO_SIDE_EFFECTS__
function z(e) {
	return Kt(e, !1);
}
function Kt(e, t) {
	return /* @__PURE__ */ R(e) ? e : new qt(e, t);
}
var qt = class {
	constructor(e, t) {
		this.dep = new Xe(), this.__v_isRef = !0, this.__v_isShallow = !1, this._rawValue = t ? e : /* @__PURE__ */ I(e), this._value = t ? e : L(e), this.__v_isShallow = t;
	}
	get value() {
		return this.dep.track(), this._value;
	}
	set value(e) {
		let t = this._rawValue, n = this.__v_isShallow || /* @__PURE__ */ F(e) || /* @__PURE__ */ Ht(e);
		e = n ? e : /* @__PURE__ */ I(e), D(e, t) && (this._rawValue = e, this._value = n ? e : L(e), this.dep.trigger());
	}
};
function B(e) {
	return /* @__PURE__ */ R(e) ? e.value : e;
}
var Jt = {
	get: (e, t, n) => t === "__v_raw" ? e : B(Reflect.get(e, t, n)),
	set: (e, t, n, r) => {
		let i = e[t];
		return /* @__PURE__ */ R(i) && !/* @__PURE__ */ R(n) ? (i.value = n, !0) : Reflect.set(e, t, n, r);
	}
};
function Yt(e) {
	return /* @__PURE__ */ Vt(e) ? e : new Proxy(e, Jt);
}
var Xt = class {
	constructor(e, t, n) {
		this.fn = e, this.setter = t, this._value = void 0, this.dep = new Xe(this), this.__v_isRef = !0, this.deps = void 0, this.depsTail = void 0, this.flags = 16, this.globalVersion = Je - 1, this.next = void 0, this.effect = this, this.__v_isReadonly = !t, this.isSSR = n;
	}
	notify() {
		if (this.flags |= 16, !(this.flags & 8) && M !== this) return Fe(this, !0), !0;
	}
	get value() {
		let e = this.dep.track();
		return Ve(this), e && (e.version = this.dep.version), this._value;
	}
	set value(e) {
		this.setter && this.setter(e);
	}
};
// @__NO_SIDE_EFFECTS__
function Zt(e, t, n = !1) {
	let r, i;
	return h(e) ? r = e : (r = e.get, i = e.set), new Xt(r, i, n);
}
var Qt = {}, $t = /* @__PURE__ */ new WeakMap(), en = void 0;
function tn(e, t = !1, n = en) {
	if (n) {
		let t = $t.get(n);
		t || $t.set(n, t = []), t.push(e);
	}
}
function nn(e, n, i = t) {
	let { immediate: a, deep: o, once: s, scheduler: l, augmentJob: u, call: f } = i, p = (e) => o ? e : /* @__PURE__ */ F(e) || o === !1 || o === 0 ? rn(e, 1) : rn(e), m, g, _, v, y = !1, b = !1;
	if (/* @__PURE__ */ R(e) ? (g = () => e.value, y = /* @__PURE__ */ F(e)) : /* @__PURE__ */ Vt(e) ? (g = () => p(e), y = !0) : d(e) ? (b = !0, y = e.some((e) => /* @__PURE__ */ Vt(e) || /* @__PURE__ */ F(e)), g = () => e.map((e) => {
		if (/* @__PURE__ */ R(e)) return e.value;
		if (/* @__PURE__ */ Vt(e)) return p(e);
		if (h(e)) return f ? f(e, 2) : e();
	})) : g = h(e) ? n ? f ? () => f(e, 2) : e : () => {
		if (_) {
			Ge();
			try {
				_();
			} finally {
				Ke();
			}
		}
		let t = en;
		en = m;
		try {
			return f ? f(e, 3, [v]) : e(v);
		} finally {
			en = t;
		}
	} : r, n && o) {
		let e = g, t = o === !0 ? 1e400 : o;
		g = () => rn(e(), t);
	}
	let x = ke(), S = () => {
		m.stop(), x && x.active && c(x.effects, m);
	};
	if (s && n) {
		let e = n;
		n = (...t) => {
			try {
				return e(...t);
			} finally {
				S();
			}
		};
	}
	let C = b ? Array(e.length).fill(Qt) : Qt, w = (e) => {
		if (m.flags & 1 && (m.dirty || e)) {
			if (n) {
				let t = m.run();
				if (e || o || y || (b ? t.some((e, t) => D(e, C[t])) : D(t, C))) {
					let e = en;
					Ge();
					try {
						_ && _(), en = m;
						let e = [
							t,
							C === Qt ? void 0 : b && C[0] === Qt ? [] : C,
							v
						];
						C = t, f ? f(n, 3, e) : n(...e);
					} finally {
						en = e, Ke();
					}
				}
			} else m.run();
		}
	};
	return u && u(w), m = new je(g), m.scheduler = l ? () => l(w, !1) : w, v = (e) => tn(e, !1, m), _ = m.onStop = () => {
		let e = $t.get(m);
		if (e) {
			if (f) f(e, 4);
			else for (let t of e) t();
			$t.delete(m);
		}
	}, n ? a ? w(!0) : C = m.run() : l ? l(w.bind(null, !0), !0) : m.run(), S.pause = m.pause.bind(m), S.resume = m.resume.bind(m), S.stop = S, S;
}
function rn(e, t = 1e400, n) {
	if (t <= 0 || !v(e) || e.__v_skip || (n ||= /* @__PURE__ */ new Map(), (n.get(e) || 0) >= t)) return e;
	if (n.set(e, t), t--, /* @__PURE__ */ R(e)) rn(e.value, t, n);
	else if (d(e)) for (let r = 0; r < e.length; r++) rn(e[r], t, n);
	else if (p(e) || f(e)) e.forEach((e) => {
		rn(e, t, n);
	});
	else if (C(e)) {
		for (let r in e) rn(e[r], t, n);
		for (let r of Object.getOwnPropertySymbols(e)) Object.prototype.propertyIsEnumerable.call(e, r) && rn(e[r], t, n);
	}
	return e;
}
// node_modules/.pnpm/@vue+runtime-core@3.5.46/node_modules/@vue/runtime-core/dist/runtime-core.esm-bundler.js
function an(e, t, n, r) {
	try {
		return r ? e(...r) : e();
	} catch (e) {
		on(e, t, n);
	}
}
function V(e, t, n, r) {
	if (h(e)) {
		let i = an(e, t, n, r);
		return i && y(i) && i.catch((e) => {
			on(e, t, n, void 0, !0);
		}), i;
	}
	if (d(e)) {
		let i = [];
		for (let a = 0; a < e.length; a++) i.push(V(e[a], t, n, r));
		return i;
	}
}
function on(e, n, r, i = !0, a = !1) {
	let o = n ? n.vnode : null, { errorHandler: s, throwUnhandledErrorInProduction: c } = n && n.appContext.config || t;
	if (n) {
		let t = n.parent, i = n.proxy, o = `https://vuejs.org/error-reference/#runtime-${r}`;
		for (; t;) {
			let n = t.ec;
			if (n && !t.isUnmounted && (!a || t.scope.active)) {
				for (let t = 0; t < n.length; t++) if (n[t](e, i, o) === !1) return;
			}
			t = t.parent;
		}
		if (s) {
			Ge(), an(s, null, 10, [
				e,
				i,
				o
			]), Ke();
			return;
		}
	}
	sn(e, r, o, i, c);
}
function sn(e, t, n, r = !0, i = !1) {
	if (i) throw e;
	console.error(e);
}
var H = [], cn = -1, ln = [], un = null, dn = 0, fn = /* @__PURE__ */ Promise.resolve(), pn = null;
function mn(e) {
	let t = pn || fn;
	return e ? t.then(this ? e.bind(this) : e) : t;
}
function hn(e) {
	let t = cn + 1, n = H.length;
	for (; t < n;) {
		let r = t + n >>> 1, i = H[r], a = Cn(i);
		a < e || a === e && i.flags & 2 ? t = r + 1 : n = r;
	}
	return t;
}
function gn(e) {
	if (!(e.flags & 1)) {
		let t = Cn(e), n = H[H.length - 1];
		!n || !(e.flags & 2) && t >= Cn(n) ? H.push(e) : H.splice(hn(t), 0, e), e.flags |= 1, _n();
	}
}
function _n() {
	pn ||= fn.then(wn);
}
function vn(e) {
	if (!d(e)) un && e.id === -1 ? un.splice(dn + 1, 0, e) : e.flags & 1 || (ln.push(e), e.flags |= 1);
	else for (let t = 0; t < e.length; t++) ln.push(e[t]);
	_n();
}
function yn(e, t, n, r = cn + 1) {
	for (; r < H.length; r++) {
		let n = H[r];
		if (n && n.flags & 2) {
			if (e && n.id !== e.uid || t !== void 0 && !(n.id >= t)) continue;
			H.splice(r, 1), r = e ? r - 1 : cn, n.flags & 4 && (n.flags &= -2), n(), n.flags & 4 || (n.flags &= -2);
		}
	}
}
function bn(e, t, n = 0) {
	if (ln.length) {
		let e = ln, r = 0;
		if (t) {
			e = [];
			for (let i = 0; i < ln.length; i++) {
				let a = ln[i];
				(a.i === void 0 ? t.has(a) : !a.i || a.i.uid < n) ? ln[r++] = a : e.push(a);
			}
		}
		let i = [...new Set(e)].sort((e, t) => Cn(e) - Cn(t));
		if (ln.length = r, un) {
			for (let e = 0; e < i.length; e++) un.push(i[e]);
			return;
		}
		for (un = i, dn = 0; dn < un.length; dn++) {
			let e = un[dn];
			e.flags & 4 && (e.flags &= -2), e.flags & 8 || e(), e.flags &= -2;
		}
		un = null, dn = 0;
	}
}
var xn = !1;
function Sn(e, t) {
	if (xn) {
		e();
		return;
	}
	let n = t === void 0 ? void 0 : new Set(ln);
	e(), xn = !0;
	try {
		yn(void 0, t), bn(void 0, n, t);
	} finally {
		xn = !1;
	}
}
var Cn = (e) => e.id == null ? e.flags & 2 ? -1 : 1e400 : e.id;
function wn(e) {
	try {
		for (cn = 0; cn < H.length; cn++) {
			let e = H[cn];
			e && !(e.flags & 8) && (e.flags & 4 && (e.flags &= -2), an(e, e.i, e.i ? 15 : 14), e.flags & 4 || (e.flags &= -2));
		}
	} finally {
		for (; cn < H.length; cn++) {
			let e = H[cn];
			e && (e.flags &= -2);
		}
		cn = -1, H.length = 0, bn(e), pn = null, (H.length || ln.length) && wn(e);
	}
}
var U = null, Tn = null;
function En(e) {
	let t = U;
	return U = e, Tn = e && e.type.__scopeId || null, t;
}
function Dn(e, t = U, n) {
	if (!t || e._n) return e;
	let r = (...n) => {
		r._d && Pi(-1);
		let i = En(t), a = ji.length, o;
		try {
			o = e(...n);
		} finally {
			for (let e = ji.length; e > a; e--) Mi();
			En(i), r._d && Pi(1);
		}
		return o;
	};
	return r._n = !0, r._c = !0, r._d = !0, r;
}
function On(e, n) {
	if (U === null) return e;
	let r = ha(U), i = e.dirs ||= [];
	for (let e = 0; e < n.length; e++) {
		let [a, o, s, c = t] = n[e];
		a && (h(a) && (a = {
			mounted: a,
			updated: a
		}), a.deep && rn(o), i.push({
			dir: a,
			instance: r,
			value: o,
			oldValue: void 0,
			arg: s,
			modifiers: c
		}));
	}
	return e;
}
function kn(e, t, n, r) {
	let i = e;
	if (r === "beforeMount") e._mount = e;
	else if (r === "beforeUpdate") {
		let n = t && t._mount;
		n && (n._latest = e, e._mount = n);
	} else if (r === "mounted") {
		let t = e._latest;
		e._mount = e._latest = void 0, t && (i = t, t._mount = void 0);
	}
	let a = i.dirs, o = t && t.dirs;
	for (let c = 0; c < a.length; c++) {
		let l = a[c];
		o ? l.oldValue = o[c].value : r === "mounted" && l.oldValue !== void 0 && (l = s({}, l, { oldValue: void 0 }));
		let u = l.dir[r];
		u && (Ge(), V(u, n, 8, [
			e.el,
			l,
			i,
			t
		]), Ke());
	}
}
function An(e, t) {
	if ($) {
		let n = $.provides, r = $.parent && $.parent.provides;
		r === n && (n = $.provides = Object.create(r)), n[e] = t;
	}
}
function jn(e, t, n = !1) {
	let r = ta();
	if (r || Rr) {
		let i = Rr ? Rr._context.provides : r ? r.parent == null || r.ce ? r.vnode.appContext && r.vnode.appContext.provides : r.parent.provides : void 0;
		if (i && e in i) return i[e];
		if (arguments.length > 1) return n && h(t) ? t.call(r && r.proxy) : t;
	}
}
var Mn = /* @__PURE__ */ Symbol.for("v-scx"), Nn = () => jn(Mn);
function Pn(e, t, n) {
	return Fn(e, t, n);
}
function Fn(e, n, i = t) {
	let { immediate: a, deep: o, flush: c, once: l } = i, u = s({}, i), d = n && a || !n && c !== "post", f;
	if (sa) {
		if (c === "sync") {
			let e = Nn();
			f = e.__watcherHandles ||= [];
		} else if (!d) {
			let e = () => {};
			return e.stop = r, e.resume = r, e.pause = r, e;
		}
	}
	let p = $;
	u.call = (e, t, n) => V(e, p, t, n);
	let m = !1;
	c === "post" ? u.scheduler = (e) => {
		e.i = p, G(e, p && p.suspense);
	} : c !== "sync" && (m = !0, u.scheduler = (e, t) => {
		t ? e() : gn(e);
	}), u.augmentJob = (e) => {
		n && (e.flags |= 4), m && (e.flags |= 2, p && (e.id = p.uid, e.i = p));
	};
	let h = nn(e, n, u);
	return sa && (f ? f.push(h) : d && h()), h;
}
function In(e, t, n) {
	let r = this.proxy, i = g(e) ? e.includes(".") ? Ln(r, e) : () => r[e] : e.bind(r, r), a;
	h(t) ? a = t : (a = t.handler, n = t);
	let o = ia(this), s = Fn(i, a.bind(r), n);
	return o(), s;
}
function Ln(e, t) {
	let n = t.split(".");
	return () => {
		let t = e;
		for (let e = 0; e < n.length && t; e++) t = t[n[e]];
		return t;
	};
}
var Rn = /* @__PURE__ */ Symbol("_vte"), zn = (e) => e.__isTeleport, Bn = /* @__PURE__ */ Symbol("_leaveCb");
function Vn(e) {
	let t = e[0];
	if (e.length > 1) {
		for (let n of e) if (n.type !== q) {
			t = n;
			break;
		}
	}
	return t;
}
function Hn(e) {
	if (!Zn(e)) return zn(e.type) && e.children ? Vn(e.children) : e;
	if (e.component) return e.component.subTree;
	let { shapeFlag: t, children: n } = e;
	if (n) {
		if (t & 16) return n[0];
		if (t & 32 && h(n.default)) return n.default();
	}
}
function Un(e, t) {
	if (e.shapeFlag & 6 && e.component) {
		e.transition = t;
		let n = e.component.subTree;
		Un(zn(n.type) && Hn(n) || n, t);
	} else if (e.shapeFlag & 128) {
		let n = e.suspense;
		if (n) {
			let e = n.isHydrating ? n.pendingBranch : n.activeBranch;
			e && Un(e, t.clone(e));
		} else e.ssContent.transition = t.clone(e.ssContent), e.ssFallback.transition = t.clone(e.ssFallback);
	} else if (e.transition = t, e.type === K && d(e.children)) {
		let n = Gr(e.children, !1);
		n && Un(n, t);
	}
}
function Wn(e) {
	if (e.component) return Wn(e.component.subTree);
	if (e.type === K) {
		let t = d(e.children) && Gr(e.children, !1);
		return t ? Wn(t) : void 0;
	}
	if (e.type !== q) return e;
}
function Gn(e) {
	e.ids = [
		e.ids[0] + e.ids[2]++ + "-",
		0,
		0
	];
}
function Kn(e, t) {
	let n;
	return !!((n = Object.getOwnPropertyDescriptor(e, t)) && !n.configurable);
}
var qn = /* @__PURE__ */ new WeakMap();
function Jn(e, n, r, a, o = !1) {
	if (d(e)) {
		e.forEach((e, t) => Jn(e, n && (d(n) ? n[t] : n), r, a, o));
		return;
	}
	if (Xn(a) && !o) {
		a.shapeFlag & 512 && a.type.__asyncResolved && a.component.subTree.component && Jn(e, n, r, a.component.subTree);
		return;
	}
	let s = a.shapeFlag & 4 ? ha(a.component) : a.el, l = o ? null : s, { i: f, r: p } = e, m = n && n.r, _ = f.refs === t ? f.refs = {} : f.refs, v = f.setupState, y = /* @__PURE__ */ I(v), b = v === t ? i : (e) => !Kn(_, e) && u(y, e), x = (e, t) => !(t && Kn(_, t));
	if (m != null && m !== p) {
		if (Yn(n), g(m)) _[m] = null, b(m) && (v[m] = null);
		else if (/* @__PURE__ */ R(m)) {
			let e = n;
			x(m, e.k) && (m.value = null), e.k && (_[e.k] = null);
		}
	}
	if (h(p)) an(p, f, 12, [l, _]);
	else {
		let t = g(p), n = /* @__PURE__ */ R(p);
		if (t || n) {
			let i = () => {
				if (e.f) {
					let n = t ? b(p) ? v[p] : _[p] : x(p) || !e.k ? p.value : _[e.k];
					if (o) d(n) && c(n, s);
					else if (d(n)) n.includes(s) || n.push(s);
					else if (t) _[p] = [s], b(p) && (v[p] = _[p]);
					else {
						let t = [s];
						x(p, e.k) && (p.value = t), e.k && (_[e.k] = t);
					}
				} else t ? (_[p] = l, b(p) && (v[p] = l)) : n && (x(p, e.k) && (p.value = l), e.k && (_[e.k] = l));
			};
			if (l) {
				let t = () => {
					i(), qn.delete(e);
				};
				t.id = -1, qn.set(e, t), G(t, r);
			} else Yn(e), i();
		}
	}
}
function Yn(e) {
	let t = qn.get(e);
	t && (t.flags |= 8, qn.delete(e));
}
ue().requestIdleCallback, ue().cancelIdleCallback;
var Xn = (e) => !!e.type.__asyncLoader, Zn = (e) => e.type.__isKeepAlive;
function Qn(e, t) {
	er(e, "a", t);
}
function $n(e, t) {
	er(e, "da", t);
}
function er(e, t, n = $) {
	let r = e.__wdc ||= () => {
		let t = n;
		for (; t;) {
			if (t.isDeactivated) return;
			t = t.parent;
		}
		return e();
	};
	if (nr(t, r, n), n) {
		let e = n.parent;
		for (; e && e.parent;) Zn(e.parent.vnode) && tr(r, t, n, e), e = e.parent;
	}
}
function tr(e, t, n, r) {
	let i = nr(t, e, r, !0), a = nr("um", () => c(r[t], i), n);
	a.flags = 16;
}
function nr(e, t, n = $, r = !1) {
	if (n) {
		let i = n[e] || (n[e] = []), a = t.__weh ||= (...r) => {
			Ge();
			let i = ia(n), a = V(t, n, e, r);
			return i(), Ke(), a;
		};
		return r ? i.unshift(a) : i.push(a), a;
	}
}
var rr = (e) => (t, n = $) => {
	sa && e !== "sp" || nr(e, (...e) => t(...e), n);
}, ir = rr("bm"), ar = rr("m"), or = rr("bu"), sr = rr("u"), cr = rr("bum"), lr = rr("um"), ur = rr("sp"), dr = rr("rtg"), fr = rr("rtc");
function pr(e, t = $) {
	nr("ec", e, t);
}
var mr = /* @__PURE__ */ Symbol.for("v-ndc");
function hr(e, t, n, r) {
	let i, a = n && n[r], o = d(e);
	if (o || g(e)) {
		let n = o && /* @__PURE__ */ Vt(e), r = !1, s = !1;
		n && (r = !/* @__PURE__ */ F(e), s = /* @__PURE__ */ Ht(e), e = it(e)), i = Array(e.length);
		for (let n = 0, o = e.length; n < o; n++) i[n] = t(r ? s ? Gt(L(e[n])) : L(e[n]) : e[n], n, void 0, a && a[n]);
	} else if (typeof e == "number") {
		if (!Number.isInteger(e) || e < 0) i = [];
		else {
			i = Array(e);
			for (let n = 0; n < e; n++) i[n] = t(n + 1, n, void 0, a && a[n]);
		}
	} else if (v(e)) {
		if (e[Symbol.iterator]) i = Array.from(e, (e, n) => t(e, n, void 0, a && a[n]));
		else {
			let n = Object.keys(e);
			i = Array(n.length);
			for (let r = 0, o = n.length; r < o; r++) {
				let o = n[r];
				i[r] = t(e[o], o, r, a && a[r]);
			}
		}
	} else i = [];
	return n && (n[r] = i), i;
}
var gr = (e) => e ? oa(e) ? ha(e) : gr(e.parent) : null, _r = /* @__PURE__ */ s(/* @__PURE__ */ Object.create(null), {
	$: (e) => e,
	$el: (e) => e.vnode.el,
	$data: (e) => e.data,
	$props: (e) => e.props,
	$attrs: (e) => e.attrs,
	$slots: (e) => e.slots,
	$refs: (e) => e.refs,
	$parent: (e) => gr(e.parent),
	$root: (e) => gr(e.root),
	$host: (e) => e.ce,
	$emit: (e) => e.emit,
	$options: (e) => Er(e),
	$forceUpdate: (e) => e.f ||= () => {
		gn(e.update);
	},
	$nextTick: (e) => e.n ||= mn.bind(e.proxy),
	$watch: (e) => In.bind(e)
}), vr = (e, n) => e !== t && !e.__isScriptSetup && u(e, n), yr = {
	get({ _: e }, n) {
		if (n === "__v_skip") return !0;
		let { ctx: r, setupState: i, data: a, props: o, accessCache: s, type: c, appContext: l } = e;
		if (n[0] !== "$") {
			let e = s[n];
			if (e !== void 0) switch (e) {
				case 1: return i[n];
				case 2: return a[n];
				case 4: return r[n];
				case 3: return o[n];
			}
			else if (vr(i, n)) return s[n] = 1, i[n];
			else if (a !== t && u(a, n)) return s[n] = 2, a[n];
			else if (u(o, n)) return s[n] = 3, o[n];
			else if (r !== t && u(r, n)) return s[n] = 4, r[n];
			else xr && (s[n] = 0);
		}
		let d = _r[n], f, p;
		if (d) return n === "$attrs" && P(e.attrs, "get", ""), d(e);
		if ((f = c.__cssModules) && (f = f[n])) return f;
		if (r !== t && u(r, n)) return s[n] = 4, r[n];
		if (p = l.config.globalProperties, u(p, n)) return p[n];
	},
	set({ _: e }, n, r) {
		let { data: i, setupState: a, ctx: o } = e;
		return vr(a, n) ? (a[n] = r, !0) : i !== t && u(i, n) ? (i[n] = r, !0) : u(e.props, n) || n[0] === "$" && n.slice(1) in e ? !1 : (o[n] = r, !0);
	},
	has({ _: { data: e, setupState: n, accessCache: r, ctx: i, appContext: a, props: o, type: s } }, c) {
		let l;
		return !!(r[c] || e !== t && c[0] !== "$" && u(e, c) || vr(n, c) || u(o, c) || u(i, c) || u(_r, c) || u(a.config.globalProperties, c) || (l = s.__cssModules) && l[c]);
	},
	defineProperty(e, t, n) {
		return n.get == null ? u(n, "value") && this.set(e, t, n.value, null) : e._.accessCache[t] = 0, Reflect.defineProperty(e, t, n);
	}
};
function br(e) {
	return d(e) ? e.reduce((e, t) => (e[t] = null, e), {}) : e;
}
var xr = !0;
function Sr(e) {
	let t = Er(e), n = e.proxy, i = e.ctx;
	xr = !1, t.beforeCreate && wr(t.beforeCreate, e, "bc");
	let { data: a, computed: o, methods: s, watch: c, provide: l, inject: u, created: f, beforeMount: p, mounted: m, beforeUpdate: g, updated: _, activated: y, deactivated: b, beforeDestroy: x, beforeUnmount: S, destroyed: C, unmounted: w, render: ee, renderTracked: te, renderTriggered: ne, errorCaptured: re, serverPrefetch: T, expose: ie, inheritAttrs: E, components: ae, directives: oe, filters: D } = t;
	if (u && Cr(u, i, null), s) for (let e in s) {
		let t = s[e];
		h(t) && (i[e] = t.bind(n));
	}
	if (a) {
		let t = a.call(n, n);
		v(t) && (e.data = /* @__PURE__ */ Lt(t));
	}
	if (xr = !0, o) for (let e in o) {
		let t = o[e], a = _a({
			get: h(t) ? t.bind(n, n) : h(t.get) ? t.get.bind(n, n) : r,
			set: !h(t) && h(t.set) ? t.set.bind(n) : r
		});
		Object.defineProperty(i, e, {
			enumerable: !0,
			configurable: !0,
			get: () => a.value,
			set: (e) => a.value = e
		});
	}
	if (c) for (let e in c) Tr(c[e], i, n, e);
	if (l) {
		let e = h(l) ? l.call(n) : l;
		Reflect.ownKeys(e).forEach((t) => {
			An(t, e[t]);
		});
	}
	f && wr(f, e, "c");
	function O(e, t) {
		d(t) ? t.forEach((t) => e(t.bind(n))) : t && e(t.bind(n));
	}
	if (O(ir, p), O(ar, m), O(or, g), O(sr, _), O(Qn, y), O($n, b), O(pr, re), O(fr, te), O(dr, ne), O(cr, S), O(lr, w), O(ur, T), d(ie)) {
		if (ie.length) {
			let t = e.exposed ||= {};
			ie.forEach((e) => {
				Object.defineProperty(t, e, {
					get: () => n[e],
					set: (t) => n[e] = t,
					enumerable: !0
				});
			});
		} else e.exposed ||= {};
	}
	ee && e.render === r && (e.render = ee), E != null && (e.inheritAttrs = E), ae && (e.components = ae), oe && (e.directives = oe), T && Gn(e);
}
function Cr(e, t, n = r) {
	d(e) && (e = jr(e));
	for (let n in e) {
		let r = e[n], i;
		i = v(r) ? "default" in r ? jn(r.from || n, r.default, !0) : jn(r.from || n) : jn(r), /* @__PURE__ */ R(i) ? Object.defineProperty(t, n, {
			enumerable: !0,
			configurable: !0,
			get: () => i.value,
			set: (e) => i.value = e
		}) : t[n] = i;
	}
}
function wr(e, t, n) {
	V(d(e) ? e.map((e) => e.bind(t.proxy)) : e.bind(t.proxy), t, n);
}
function Tr(e, t, n, r) {
	let i = r.includes(".") ? Ln(n, r) : () => n[r];
	if (g(e)) {
		let n = t[e];
		h(n) && Pn(i, n);
	} else if (h(e)) Pn(i, e.bind(n));
	else if (v(e)) {
		if (d(e)) e.forEach((e) => Tr(e, t, n, r));
		else {
			let r = h(e.handler) ? e.handler.bind(n) : t[e.handler];
			h(r) && Pn(i, r, e);
		}
	}
}
function Er(e) {
	let t = e.type, { mixins: n, extends: r } = t, { mixins: i, optionsCache: a, config: { optionMergeStrategies: o } } = e.appContext, s = a.get(t), c;
	return s ? c = s : !i.length && !n && !r ? c = t : (c = {}, i.length && i.forEach((e) => Dr(c, e, o, !0)), Dr(c, t, o)), v(t) && a.set(t, c), c;
}
function Dr(e, t, n, r = !1) {
	let { mixins: i, extends: a } = t;
	a && Dr(e, a, n, !0), i && i.forEach((t) => Dr(e, t, n, !0));
	for (let i in t) if (!(r && i === "expose")) {
		let r = Or[i] || n && n[i];
		e[i] = r ? r(e[i], t[i]) : t[i];
	}
	return e;
}
var Or = {
	data: kr,
	props: Nr,
	emits: Nr,
	methods: Mr,
	computed: Mr,
	beforeCreate: W,
	created: W,
	beforeMount: W,
	mounted: W,
	beforeUpdate: W,
	updated: W,
	beforeDestroy: W,
	beforeUnmount: W,
	destroyed: W,
	unmounted: W,
	activated: W,
	deactivated: W,
	errorCaptured: W,
	serverPrefetch: W,
	components: Mr,
	directives: Mr,
	watch: Pr,
	provide: kr,
	inject: Ar
};
function kr(e, t) {
	return t ? e ? function() {
		return s(h(e) ? e.call(this, this) : e, h(t) ? t.call(this, this) : t);
	} : t : e;
}
function Ar(e, t) {
	return Mr(jr(e), jr(t));
}
function jr(e) {
	if (d(e)) {
		let t = {};
		for (let n = 0; n < e.length; n++) t[e[n]] = e[n];
		return t;
	}
	return e;
}
function W(e, t) {
	return e ? [...new Set([].concat(e, t))] : t;
}
function Mr(e, t) {
	return e ? s(/* @__PURE__ */ Object.create(null), e, t) : t;
}
function Nr(e, t) {
	return e ? d(e) && d(t) ? [.../* @__PURE__ */ new Set([...e, ...t])] : s(/* @__PURE__ */ Object.create(null), br(e), br(t ?? {})) : t;
}
function Pr(e, t) {
	if (!e) return t;
	if (!t) return e;
	let n = s(/* @__PURE__ */ Object.create(null), e);
	for (let r in t) n[r] = W(e[r], t[r]);
	return n;
}
function Fr() {
	return {
		app: null,
		config: {
			isNativeTag: i,
			performance: !1,
			globalProperties: {},
			optionMergeStrategies: {},
			errorHandler: void 0,
			warnHandler: void 0,
			compilerOptions: {}
		},
		mixins: [],
		components: {},
		directives: {},
		provides: /* @__PURE__ */ Object.create(null),
		optionsCache: /* @__PURE__ */ new WeakMap(),
		propsCache: /* @__PURE__ */ new WeakMap(),
		emitsCache: /* @__PURE__ */ new WeakMap()
	};
}
var Ir = 0;
function Lr(e, t) {
	return function(n, r = null) {
		h(n) || (n = s({}, n)), r != null && !v(r) && (r = null);
		let i = Fr(), a = /* @__PURE__ */ new WeakSet(), o = [], c = !1, l = i.app = {
			_uid: Ir++,
			_component: n,
			_props: r,
			_container: null,
			_context: i,
			_instance: null,
			version: va,
			get config() {
				return i.config;
			},
			set config(e) {},
			use(e, ...t) {
				return a.has(e) || (e && h(e.install) ? (a.add(e), e.install(l, ...t)) : h(e) && (a.add(e), e(l, ...t))), l;
			},
			mixin(e) {
				return i.mixins.includes(e) || i.mixins.push(e), l;
			},
			component(e, t) {
				return t ? (i.components[e] = t, l) : i.components[e];
			},
			directive(e, t) {
				return t ? (i.directives[e] = t, l) : i.directives[e];
			},
			mount(a, o, s) {
				if (!c) {
					let u = l._ceVNode || Q(n, r);
					return u.appContext = i, s === !0 ? s = "svg" : s === !1 && (s = void 0), o && t ? t(u, a) : e(u, a, s), c = !0, l._container = a, a.__vue_app__ = l, ha(u.component);
				}
			},
			onUnmount(e) {
				o.push(e);
			},
			unmount() {
				c && (V(o, l._instance, 16), e(null, l._container), delete l._container.__vue_app__);
			},
			provide(e, t) {
				return i.provides[e] = t, l;
			},
			runWithContext(e) {
				let t = Rr;
				Rr = l;
				try {
					return e();
				} finally {
					Rr = t;
				}
			}
		};
		return l;
	};
}
var Rr = null, zr = (e, t) => t === "modelValue" || t === "model-value" ? e.modelModifiers : e[`${t}Modifiers`] || e[`${T(t)}Modifiers`] || e[`${E(t)}Modifiers`];
function Br(e, n, ...r) {
	if (e.isUnmounted) return;
	let i = e.vnode.props || t, a = r, o = n.startsWith("update:"), s = o && zr(i, n.slice(7));
	s && (s.trim && (a = r.map((e) => g(e) ? e.trim() : e)), s.number && (a = a.map(ce)));
	let c, l = i[c = oe(n)] || i[c = oe(T(n))];
	!l && o && (l = i[c = oe(E(n))]), l && V(l, e, 6, a);
	let u = i[c + "Once"];
	if (u) {
		if (!e.emitted) e.emitted = {};
		else if (e.emitted[c]) return;
		e.emitted[c] = !0, V(u, e, 6, a);
	}
}
var Vr = /* @__PURE__ */ new WeakMap();
function Hr(e, t, n = !1) {
	let r = n ? Vr : t.emitsCache, i = r.get(e);
	if (i !== void 0) return i;
	let a = e.emits, o = {}, c = !1;
	if (!h(e)) {
		let r = (e) => {
			let n = Hr(e, t, !0);
			n && (c = !0, s(o, n));
		};
		!n && t.mixins.length && t.mixins.forEach(r), e.extends && r(e.extends), e.mixins && e.mixins.forEach(r);
	}
	return !a && !c ? (v(e) && r.set(e, null), null) : (d(a) ? a.forEach((e) => o[e] = null) : s(o, a), v(e) && r.set(e, o), o);
}
function Ur(e, t) {
	return !e || !a(t) ? !1 : (t = t.slice(2), t = t === "Once" ? t : t.replace(/Once$/, ""), u(e, t[0].toLowerCase() + t.slice(1)) || u(e, E(t)) || u(e, t));
}
function Wr(e) {
	let { type: t, vnode: n, proxy: r, withProxy: i, propsOptions: [a], slots: s, attrs: c, emit: l, render: u, renderCache: d, props: f, data: p, setupState: m, ctx: h, inheritAttrs: g } = e, _ = En(e), v, y;
	try {
		if (n.shapeFlag & 4) {
			let e = i || r, t = e;
			v = Ki(u.call(t, e, d, f, m, p, h)), y = c;
		} else {
			let e = t;
			v = Ki(e.length > 1 ? e(f, {
				attrs: c,
				slots: s,
				emit: l
			}) : e(f, null)), y = t.props ? c : Kr(c);
		}
	} catch (t) {
		ji.length = 0, on(t, e, 1), v = Q(q);
	}
	let b = v;
	if (y && g !== !1) {
		let e = Object.keys(y), { shapeFlag: t } = b;
		e.length && t & 7 && (a && e.some(o) && (y = qr(y, a)), b = Ui(b, y, !1, !0));
	}
	return n.dirs && (b = Ui(b, null, !1, !0), b.dirs = b.dirs ? b.dirs.concat(n.dirs) : n.dirs), n.transition && Un(zn(b.type) && Hn(b) || b, n.transition), v = b, En(_), v;
}
function Gr(e, t = !0) {
	let n;
	for (let t = 0; t < e.length; t++) {
		let r = e[t];
		if (Li(r)) {
			if (r.type !== q || r.children === "v-if") {
				if (n) return;
				n = r;
			}
		} else return;
	}
	return n;
}
var Kr = (e) => {
	let t;
	for (let n in e) (n === "class" || n === "style" || a(n)) && ((t ||= {})[n] = e[n]);
	return t;
}, qr = (e, t) => {
	let n = {};
	for (let r in e) o(r) && r.slice(9) in t || (n[r] = e[r]);
	return n;
};
function Jr(e, t, n) {
	let { props: r, children: i, component: a } = e, { props: o, children: s, patchFlag: c } = t, l = a.emitsOptions;
	if (t.dirs || t.transition) return !0;
	if (n && c >= 0) {
		if (c & 1024) return !0;
		if (c & 16) return r ? Yr(r, o, l) : !!o;
		if (c & 8) {
			let e = t.dynamicProps;
			for (let t = 0; t < e.length; t++) {
				let n = e[t];
				if (Xr(o, r, n) && !Ur(l, n)) return !0;
			}
		}
	} else return (i || s) && (!s || !s.$stable) ? !0 : r === o ? !1 : r ? !o || Yr(r, o, l) : !!o;
	return !1;
}
function Yr(e, t, n) {
	let r = Object.keys(t);
	if (r.length !== Object.keys(e).length) return !0;
	for (let i = 0; i < r.length; i++) {
		let a = r[i];
		if (!u(e, a) || Xr(t, e, a) && !Ur(n, a)) return !0;
	}
	return !1;
}
function Xr(e, t, n) {
	let r = e[n], i = t[n];
	return n === "style" && v(r) && v(i) ? !Ce(r, i) : r !== i;
}
function Zr({ vnode: e, parent: t, suspense: n }, r) {
	for (; t;) {
		let n = t.subTree;
		if (n.suspense && n.suspense.activeBranch === e && (n.suspense.vnode.el = n.el = r, e = n), n === e) (e = t.vnode).el = r, t = t.parent;
		else break;
	}
	n && n.activeBranch === e && (n.vnode.el = r);
}
var Qr = {}, $r = () => Object.create(Qr), ei = (e) => Object.getPrototypeOf(e) === Qr;
function ti(e, t, n, r = !1) {
	let i = {}, a = $r();
	e.propsDefaults = /* @__PURE__ */ Object.create(null), ri(e, t, i, a);
	for (let t in e.propsOptions[0]) t in i || (i[t] = void 0);
	e.props = n ? r ? i : /* @__PURE__ */ Rt(i) : e.type.props ? i : a, e.attrs = a;
}
function ni(e, t, n, r) {
	let { props: i, attrs: a, vnode: { patchFlag: o } } = e, s = /* @__PURE__ */ I(i), [c] = e.propsOptions, l = !1;
	if ((r || o > 0) && !(o & 16)) {
		if (o & 8) {
			let n = e.vnode.dynamicProps;
			for (let r = 0; r < n.length; r++) {
				let o = n[r];
				if (Ur(e.emitsOptions, o)) continue;
				let d = t[o];
				if (c) {
					if (u(a, o)) d !== a[o] && (a[o] = d, l = !0);
					else {
						let t = T(o);
						i[t] = ii(c, s, t, d, e, !1);
					}
				} else d !== a[o] && (a[o] = d, l = !0);
			}
		}
	} else {
		ri(e, t, i, a) && (l = !0);
		let r;
		for (let a in s) t && (u(t, a) || (r = E(a)) !== a && u(t, r)) || (c ? n && (n[a] !== void 0 || n[r] !== void 0) && (i[a] = ii(c, s, a, void 0, e, !0)) : delete i[a]);
		if (a !== s) for (let e in a) t && u(t, e) || (delete a[e], l = !0);
	}
	l && nt(e.attrs, "set", "");
}
function ri(e, n, r, i) {
	let [a, o] = e.propsOptions, s = !1, c;
	if (n) for (let t in n) {
		if (ee(t)) continue;
		let l = n[t], d;
		a && u(a, d = T(t)) ? !o || !o.includes(d) ? r[d] = l : (c ||= {})[d] = l : Ur(e.emitsOptions, t) || t in i && l === i[t] || (i[t] = l, s = !0);
	}
	if (o) {
		let n = /* @__PURE__ */ I(r), i = c || t;
		for (let t = 0; t < o.length; t++) {
			let s = o[t];
			r[s] = ii(a, n, s, i[s], e, !u(i, s));
		}
	}
	return s;
}
function ii(e, t, n, r, i, a) {
	let o = e[n];
	if (o != null) {
		let e = u(o, "default");
		if (e && r === void 0) {
			let e = o.default;
			if (o.type !== Function && !o.skipFactory && h(e)) {
				let { propsDefaults: a } = i;
				if (n in a) r = a[n];
				else {
					let o = ia(i);
					r = a[n] = e.call(null, t), o();
				}
			} else r = e;
			i.ce && i.ce._setProp(n, r);
		}
		o[0] && (a && !e ? r = !1 : o[1] && (r === "" || r === E(n)) && (r = !0));
	}
	return r;
}
var ai = /* @__PURE__ */ new WeakMap();
function oi(e, r, i = !1) {
	let a = i ? ai : r.propsCache, o = a.get(e);
	if (o) return o;
	let c = e.props, l = {}, f = [], p = !1;
	if (!h(e)) {
		let t = (e) => {
			p = !0;
			let [t, n] = oi(e, r, !0);
			s(l, t), n && f.push(...n);
		};
		!i && r.mixins.length && r.mixins.forEach(t), e.extends && t(e.extends), e.mixins && e.mixins.forEach(t);
	}
	if (!c && !p) return v(e) && a.set(e, n), n;
	if (d(c)) for (let e = 0; e < c.length; e++) {
		let n = T(c[e]);
		si(n) && (l[n] = t);
	}
	else if (c) for (let e in c) {
		let t = T(e);
		if (si(t)) {
			let n = c[e], r = l[t] = d(n) || h(n) ? { type: n } : s({}, n), i = r.type, a = !1, o = !0;
			if (d(i)) for (let e = 0; e < i.length; ++e) {
				let t = i[e], n = h(t) && t.name;
				if (n === "Boolean") {
					a = !0;
					break;
				}
				n === "String" && (o = !1);
			}
			else a = h(i) && i.name === "Boolean";
			r[0] = a, r[1] = o, (a || u(r, "default")) && f.push(t);
		}
	}
	let m = [l, f];
	return v(e) && a.set(e, m), m;
}
function si(e) {
	return e[0] !== "$" && !ee(e);
}
var ci = (e) => e === "_" || e === "_ctx" || e === "$stable", li = (e) => d(e) ? e.map(Ki) : [Ki(e)], ui = (e, t, n) => {
	if (t._n) return t;
	let r = Dn((...e) => li(t(...e)), n);
	return r._c = !1, r;
}, di = (e, t, n) => {
	let r = e._ctx;
	for (let n in e) {
		if (ci(n)) continue;
		let i = e[n];
		if (h(i)) t[n] = ui(n, i, r);
		else if (i != null) {
			let e = li(i);
			t[n] = () => e;
		}
	}
}, fi = (e, t) => {
	let n = li(t);
	e.slots.default = () => n;
}, pi = (e, t, n) => {
	for (let r in t) (n || !ci(r)) && (e[r] = t[r]);
}, mi = (e, t, n) => {
	let r = e.slots = $r();
	if (e.vnode.shapeFlag & 32) {
		let e = t._;
		e ? (pi(r, t, n), n && se(r, "_", e, !0)) : di(t, r);
	} else t && fi(e, t);
}, hi = (e, n, r) => {
	let { vnode: i, slots: a } = e, o = !0, s = t;
	if (i.shapeFlag & 32) {
		let e = n._;
		e ? r && e === 1 ? o = !1 : pi(a, n, r) : (o = !n.$stable, di(n, a)), s = n;
	} else n && (fi(e, n), s = { default: 1 });
	if (o) for (let e in a) !ci(e) && s[e] == null && delete a[e];
}, G = Oi;
function gi(e) {
	return _i(e);
}
function _i(e, i) {
	let a = ue();
	a.__VUE__ = !0;
	let { insert: o, remove: s, patchProp: c, createElement: l, createText: u, createComment: d, setText: f, setElementText: p, parentNode: m, nextSibling: h, setScopeId: g = r, insertStaticContent: _ } = e, v = (e, t, r, i = null, a = null, o = null, s = void 0, c = null, l = !!t.dynamicChildren) => {
		if (e === t) return;
		e && !Ri(e, t) && (i = ye(e), he(e, a, o, !0), e = null), t.patchFlag === -2 && (l = !1, t.dynamicChildren = null), t.dynamicChildren && e && e.dynamicChildren && e.dynamicChildren.hasOnce && (t.dynamicChildren === n && (t.dynamicChildren = []), t.dynamicChildren.hasOnce = !0);
		let { type: u, ref: d, shapeFlag: f } = t;
		switch (u) {
			case ki:
				y(e, t, r, i);
				break;
			case q:
				b(e, t, r, i);
				break;
			case Ai:
				e ?? x(t, r, i, s);
				break;
			case K:
				ae(e, t, r, i, a, o, s, c, l);
				break;
			default: f & 1 ? w(e, t, r, i, a, o, s, c, l) : f & 6 ? oe(e, t, r, i, a, o, s, c, l) : (f & 64 || f & 128) && u.process(e, t, r, i, a, o, s, c, l, xe);
		}
		d != null && a ? Jn(d, e && e.ref, o, t || e, !t) : d == null && e && e.ref != null && Jn(e.ref, null, o, e, !0);
	}, y = (e, t, n, r) => {
		if (e == null) o(t.el = u(t.children), n, r);
		else {
			let n = t.el = e.el;
			t.children !== e.children && f(n, t.children);
		}
	}, b = (e, t, n, r) => {
		e == null ? o(t.el = d(t.children || ""), n, r) : t.el = e.el;
	}, x = (e, t, n, r) => {
		[e.el, e.anchor] = _(e.children, t, n, r, e.el, e.anchor);
	}, S = ({ el: e, anchor: t }, n, r) => {
		let i;
		for (; e && e !== t;) i = h(e), o(e, n, r), e = i;
		o(t, n, r);
	}, C = ({ el: e, anchor: t }) => {
		let n;
		for (; e && e !== t;) n = h(e), s(e), e = n;
		s(t);
	}, w = (e, t, n, r, i, a, o, s, c) => {
		if (t.type === "svg" ? o = "svg" : t.type === "math" && (o = "mathml"), e == null) te(t, n, r, i, a, o, s, c);
		else {
			let n = e.el && e.el._isVueCE ? e.el : null;
			try {
				n && n._beginPatch(), T(e, t, i, a, o, s, c);
			} finally {
				n && n._endPatch();
			}
		}
	}, te = (e, t, n, r, i, a, s, u) => {
		let d, f, { props: m, shapeFlag: h, transition: g, dirs: _ } = e;
		if (d = e.el = l(e.type, a, m && m.is, m), h & 8 ? p(d, e.children) : h & 16 && re(e.children, d, null, r, i, vi(e, a), s, u), _ && kn(e, null, r, "created"), ne(d, e, e.scopeId, s, r), m) {
			for (let e in m) e !== "value" && !ee(e) && c(d, e, null, m[e], a, r);
			"value" in m && c(d, "value", null, m.value, a), (f = m.onVnodeBeforeMount) && Xi(f, r, e);
		}
		_ && kn(e, null, r, "beforeMount");
		let v = bi(i, g);
		v ? g.beforeEnter(d) : g && !g.persisted && (d[Di] = !0), o(d, t, n), ((f = m && m.onVnodeMounted) || v || _) && G(() => {
			try {
				f && Xi(f, r, e), v && g.enter(d), _ && kn(e, null, r, "mounted");
			} finally {}
		}, i);
	}, ne = (e, t, n, r, i) => {
		if (n && g(e, n), r) for (let t = 0; t < r.length; t++) g(e, r[t]);
		if (i) {
			let n = i.subTree;
			if (t === n || Ei(n.type) && (n.ssContent === t || n.ssFallback === t)) {
				let t = i.vnode;
				ne(e, t, t.scopeId, t.slotScopeIds, i.parent);
			}
		}
	}, re = (e, t, n, r, i, a, o, s, c = 0) => {
		for (let l = c; l < e.length; l++) {
			let c = e[l] = s ? qi(e[l]) : Ki(e[l]);
			v(null, c, t, n, r, i, a, o, s);
		}
	}, T = (e, n, r, i, a, o, s) => {
		let l = n.el = e.el, { patchFlag: u, dynamicChildren: d, dirs: f } = n;
		u |= e.patchFlag & 16;
		let m = e.props || t, h = n.props || t, g;
		if (r && yi(r, !1), (g = h.onVnodeBeforeUpdate) && Xi(g, r, n, e), f && kn(n, e, r, "beforeUpdate"), r && yi(r, !0), d && (!e.dynamicChildren || e.dynamicChildren.length !== d.length) && (u = 0, s = !1, d = null), (m.innerHTML && h.innerHTML == null || m.textContent && h.textContent == null) && p(l, ""), d ? ie(e.dynamicChildren, d, l, r, i, vi(n, a), o) : s || de(e, n, l, null, r, i, vi(n, a), o, !1), u > 0) {
			if (u & 16) E(l, m, h, r, a);
			else if (u & 2 && m.class !== h.class && c(l, "class", null, h.class, a), u & 4 && c(l, "style", m.style, h.style, a), u & 8) {
				let e = n.dynamicProps;
				for (let t = 0; t < e.length; t++) {
					let n = e[t], i = m[n], o = h[n];
					(o !== i || n === "value") && c(l, n, i, o, a, r);
				}
			}
			u & 1 && e.children !== n.children && p(l, n.children);
		} else !s && d == null && E(l, m, h, r, a);
		((g = h.onVnodeUpdated) || f) && G(() => {
			g && Xi(g, r, n, e), f && kn(n, e, r, "updated");
		}, i);
	}, ie = (e, t, n, r, i, a, o) => {
		for (let s = 0; s < t.length; s++) {
			let c = e[s], l = t[s], u = c.el || Ti(c), d = u && (c.type === K || !Ri(c, l) || c.shapeFlag & 198) ? m(u) : n;
			v(c, l, d, null, r, i, a, o, !0);
		}
	}, E = (e, n, r, i, a) => {
		if (n !== r) {
			if (n !== t) for (let t in n) !ee(t) && !(t in r) && c(e, t, n[t], null, a, i);
			for (let t in r) {
				if (ee(t)) continue;
				let o = r[t], s = n[t];
				o !== s && t !== "value" && c(e, t, s, o, a, i);
			}
			"value" in r && c(e, "value", n.value, r.value, a);
		}
	}, ae = (e, t, n, r, i, a, s, c, l) => {
		let d = t.el = e ? e.el : u(""), f = t.anchor = e ? e.anchor : u(""), { patchFlag: p, dynamicChildren: m, slotScopeIds: h } = t;
		h && (c = c ? c.concat(h) : h), e == null ? (o(d, n, r), o(f, n, r), re(t.children || [], n, f, i, a, s, c, l)) : p > 0 && p & 64 && m && e.dynamicChildren && e.dynamicChildren.length === m.length ? (ie(e.dynamicChildren, m, n, i, a, s, c), (t.key != null || i && t === i.subTree) && xi(e, t, !0)) : de(e, t, n, f, i, a, s, c, l);
	}, oe = (e, t, n, r, i, a, o, s, c) => {
		t.slotScopeIds = s, e == null ? t.shapeFlag & 512 ? i.ctx.activate(t, n, r, o, c) : D(t, n, r, i, a, o, c) : se(e, t, c);
	}, D = (e, t, n, r, i, a, o) => {
		let s = e.component = ea(e, r, i);
		if (Zn(e) && (s.ctx.renderer = xe), ca(s, !1, o), s.asyncDep) {
			if (i && i.registerDep(s, ce, o, a), !e.el) {
				let r = s.subTree = Q(q);
				b(null, r, t, n), e.placeholder = r.el;
			}
		} else ce(s, e, t, n, i, a, o);
	}, se = (e, t, n) => {
		let r = t.component = e.component;
		if (Jr(e, t, n)) {
			if (r.asyncDep && !r.asyncResolved) {
				t.el = e.el, t.placeholder = e.placeholder, le(r, t, n);
				return;
			}
			r.next = t, r.update();
		} else t.el = e.el, t.placeholder = e.placeholder, r.vnode = t;
	}, ce = (e, t, n, r, i, a, o) => {
		let s = () => {
			if (e.isMounted) {
				let { next: t, bu: n, u: r, parent: s, vnode: c } = e;
				{
					let n = Ci(e);
					if (n) {
						t && (t.el = c.el, le(e, t, o)), n.asyncDep.then(() => {
							let t = () => {
								e.job.flags & 8 || (i && i.pendingBranch ? G(t, i) : l());
							};
							t.flags = 48, G(t, i);
						});
						return;
					}
				}
				let u = t, d;
				yi(e, !1), t ? (t.el = c.el, le(e, t, o)) : t = c, n && O(n), (d = t.props && t.props.onVnodeBeforeUpdate) && Xi(d, s, t, c), yi(e, !0);
				let f = Wr(e), p = e.subTree;
				e.subTree = f, v(p, f, m(p.el || Ti(p)), ye(p), e, i, a), t.el = f.el, u === null && Zr(e, f.el), r && G(r, i), (d = t.props && t.props.onVnodeUpdated) && G(() => Xi(d, s, t, c), i);
			} else {
				let o, { el: s, props: c } = t, { bm: l, m: u, parent: d, root: f, type: p } = e, m = Xn(t);
				if (yi(e, !1), l && O(l), !m && (o = c && c.onVnodeBeforeMount) && Xi(o, d, t), yi(e, !0), s && Ce) {
					let t = () => {
						e.subTree = Wr(e), Ce(s, e.subTree, e, i, null);
					};
					m && p.__asyncHydrate ? p.__asyncHydrate(s, e, t) : t();
				} else {
					f.ce && f.ce._hasShadowRoot() && f.ce._injectChildStyle(p, e.parent ? e.parent.type : void 0);
					let o = e.subTree = Wr(e);
					v(null, o, n, r, e, i, a), t.el = o.el;
				}
				if (u && G(u, i), !m && (o = c && c.onVnodeMounted)) {
					let e = t;
					G(() => Xi(o, d, e), i);
				}
				(t.shapeFlag & 256 || d && Xn(d.vnode) && d.vnode.shapeFlag & 256) && e.a && G(e.a, i), e.isMounted = !0, t = n = r = null;
			}
		};
		e.scope.on();
		let c = e.effect = new je(s);
		e.scope.off();
		let l = e.update = c.run.bind(c), u = e.job = c.runIfDirty.bind(c);
		u.i = e, u.id = e.uid, c.scheduler = () => gn(u), yi(e, !0), l();
	}, le = (e, t, n) => {
		t.component = e;
		let r = e.vnode.props;
		e.vnode = t, e.next = null, ni(e, t.props, r, n), hi(e, t.children, n), Ge(), yn(e), Ke();
	}, de = (e, t, n, r, i, a, o, s, c = !1) => {
		let l = e && e.children, u = e ? e.shapeFlag : 0, d = t.children, { patchFlag: f, shapeFlag: m } = t;
		if (f > 0) {
			if (f & 128) {
				pe(l, d, n, r, i, a, o, s, c);
				return;
			}
			if (f & 256) {
				fe(l, d, n, r, i, a, o, s, c);
				return;
			}
		}
		m & 8 ? (u & 16 && ve(l, i, a), d !== l && p(n, d)) : u & 16 ? m & 16 ? pe(l, d, n, r, i, a, o, s, c) : ve(l, i, a, !0) : (u & 8 && p(n, ""), m & 16 && re(d, n, r, i, a, o, s, c));
	}, fe = (e, t, r, i, a, o, s, c, l) => {
		e ||= n, t ||= n;
		let u = e.length, d = t.length, f = Math.min(u, d), p = 0;
		for (; p < f; p++) {
			let n = t[p] = l ? qi(t[p]) : Ki(t[p]);
			v(e[p], n, r, null, a, o, s, c, l);
		}
		u > d ? ve(e, a, o, !0, !1, f) : re(t, r, i, a, o, s, c, l, f);
	}, pe = (e, t, r, i, a, o, s, c, l) => {
		let u = 0, d = t.length, f = e.length - 1, p = d - 1;
		for (; u <= f && u <= p;) {
			let n = e[u], i = t[u] = l ? qi(t[u]) : Ki(t[u]);
			if (Ri(n, i)) v(n, i, r, null, a, o, s, c, l);
			else break;
			u++;
		}
		for (; u <= f && u <= p;) {
			let n = e[f], i = t[p] = l ? qi(t[p]) : Ki(t[p]);
			if (Ri(n, i)) v(n, i, r, null, a, o, s, c, l);
			else break;
			f--, p--;
		}
		if (u > f) {
			if (u <= p) {
				let e = p + 1, n = e < d ? t[e].el : i;
				for (; u <= p;) v(null, t[u] = l ? qi(t[u]) : Ki(t[u]), r, n, a, o, s, c, l), u++;
			}
		} else if (u > p) for (; u <= f;) he(e[u], a, o, !0), u++;
		else {
			let m = u, h = u, g = /* @__PURE__ */ new Map();
			for (u = h; u <= p; u++) {
				let e = t[u] = l ? qi(t[u]) : Ki(t[u]);
				e.key != null && g.set(e.key, u);
			}
			let _, y = 0, b = p - h + 1, x = !1, S = 0, C = Array(b);
			for (u = 0; u < b; u++) C[u] = 0;
			for (u = m; u <= f; u++) {
				let n = e[u];
				if (y >= b) {
					he(n, a, o, !0);
					continue;
				}
				let i;
				if (n.key != null) i = g.get(n.key);
				else for (_ = h; _ <= p; _++) if (C[_ - h] === 0 && Ri(n, t[_])) {
					i = _;
					break;
				}
				i === void 0 ? he(n, a, o, !0) : (C[i - h] = u + 1, i >= S ? S = i : x = !0, v(n, t[i], r, null, a, o, s, c, l), y++);
			}
			let w = x ? Si(C) : n;
			for (_ = w.length - 1, u = b - 1; u >= 0; u--) {
				let e = h + u, n = t[e], f = t[e + 1], p = e + 1 < d ? f.el || Ti(f) : i;
				C[u] === 0 ? v(null, n, r, p, a, o, s, c, l) : x && (_ < 0 || u !== w[_] ? me(n, r, p, 2) : _--);
			}
		}
	}, me = (e, t, n, r, i = null) => {
		let { el: a, type: c, transition: l, children: u, shapeFlag: d } = e;
		if (d & 6) me(e.component.subTree, t, n, r);
		else if (d & 128) e.suspense.move(t, n, r);
		else if (d & 64) c.move(e, t, n, xe);
		else if (c === K) {
			o(a, t, n);
			for (let e = 0; e < u.length; e++) me(u[e], t, n, r);
			o(e.anchor, t, n);
		} else if (c === Ai) S(e, t, n);
		else if (r !== 2 && d & 1 && l) {
			if (r === 0) l.persisted && !a[Bn] ? o(a, t, n) : (l.beforeEnter(a), o(a, t, n), G(() => l.enter(a), i));
			else {
				let { leave: r, delayLeave: i, afterLeave: c } = l, u = () => {
					e.ctx.isUnmounted ? s(a) : o(a, t, n);
				}, d = () => {
					let e = a._isLeaving || !!a[Bn];
					a._isLeaving && a[Bn](!0), l.persisted && !e ? u() : r(a, () => {
						u(), c && c();
					});
				};
				i ? i(a, u, d) : d();
			}
		} else o(a, t, n);
	}, he = (e, t, n, r = !1, i = !1) => {
		let { type: a, props: o, ref: s, children: c, dynamicChildren: l, shapeFlag: u, patchFlag: d, dirs: f, cacheIndex: p, memo: m } = e;
		if ((d === -2 || l && l.hasOnce) && (i = !1), s != null && (Ge(), Jn(s, null, n, e, !0), Ke()), p == null || e.ctx && e.ctx !== t || (t.renderCache[p] = void 0), u & 256 && t.ctx.deactivate(e)) return;
		let h = u & 1 && f, g = !Xn(e), _;
		if (g && (_ = o && o.onVnodeBeforeUnmount) && Xi(_, t, e), u & 6) _e(e.component, n, r);
		else {
			if (u & 128) {
				e.suspense.unmount(n, r);
				return;
			}
			h && kn(e, null, t, "beforeUnmount"), u & 64 ? e.type.remove(e, t, n, xe, r) : l && !l.hasOnce && (a !== K || d > 0 && d & 64) ? ve(l, t, n, !1, !0) : (a === K && d & 384 || !i && u & 16) && ve(c, t, n), r && k(e);
		}
		let v = m != null && p == null;
		(g && (_ = o && o.onVnodeUnmounted) || h || v) && G(() => {
			_ && Xi(_, t, e), h && kn(e, null, t, "unmounted"), v && (e.el = null);
		}, n);
	}, k = (e) => {
		let { type: t, el: n, anchor: r, transition: i } = e, a = t === K;
		if (a && !i) {
			ge(n, r);
			return;
		}
		if (t === Ai) {
			C(e), i && !i.persisted && i.afterLeave && i.afterLeave();
			return;
		}
		let o = a ? Wn(e) : e, c = () => {
			a ? m(n) && ge(n, r) : s(n), i && !i.persisted && i.afterLeave && i.afterLeave();
		};
		if (o && o.shapeFlag & 1 && i && !i.persisted) {
			let { leave: e, delayLeave: t } = i, n = o.el, r = () => e(n, c);
			t ? t(n, c, r) : r();
		} else c();
	}, ge = (e, t) => {
		let n;
		for (; e !== t;) n = h(e), s(e), e = n;
		s(t);
	}, _e = (e, t, n) => {
		let { bum: r, scope: i, job: a, subTree: o, um: s, m: c, a: l } = e;
		wi(c), wi(l), r && O(r), i.stop(), a ? (a.flags |= 8, he(o, e, t, n)) : o && (o.transition = e.vnode.transition, he(o, e, t, n)), s && G(s, t);
		let u = () => {
			e.isUnmounted = !0;
		};
		u.flags = 16, G(u, t);
	}, ve = (e, t, n, r = !1, i = !1, a = 0) => {
		for (let o = a; o < e.length; o++) he(e[o], t, n, r, i);
	}, ye = (e) => {
		if (e.shapeFlag & 6) return ye(e.component.subTree);
		if (e.shapeFlag & 128) return e.suspense.next();
		let t = h(e.anchor || e.el), n = t && t[Rn];
		return n ? h(n) : t;
	}, be = (e, t, n) => {
		Sn(() => {
			e == null ? t._vnode && he(t._vnode, null, null, !0) : v(t._vnode || null, e, t, null, null, null, n), t._vnode = e;
		}, e && t._vnode ? void 0 : e && e.component ? e.component.uid : $i());
	}, xe = {
		p: v,
		um: he,
		m: me,
		r: k,
		mt: D,
		mc: re,
		pc: de,
		pbc: ie,
		n: ye,
		o: e
	}, Se, Ce;
	return i && ([Se, Ce] = i(xe)), {
		render: be,
		hydrate: Se,
		createApp: Lr(be, Se)
	};
}
function vi({ type: e, props: t }, n) {
	return n === "svg" && e === "foreignObject" || n === "mathml" && e === "annotation-xml" && t && t.encoding && t.encoding.includes("html") ? void 0 : n;
}
function yi({ effect: e, job: t }, n) {
	n ? (e.flags |= 32, t.flags |= 4) : (e.flags &= -33, t.flags &= -5);
}
function bi(e, t) {
	return (!e || e && !e.pendingBranch) && t && !t.persisted;
}
function xi(e, t, n = !1) {
	let r = e.children, i = t.children;
	if (d(r) && d(i)) for (let e = 0; e < r.length; e++) {
		let t = r[e], a = i[e];
		a.shapeFlag & 1 && !a.dynamicChildren && ((a.patchFlag <= 0 || a.patchFlag === 32) && (a = i[e] = qi(i[e]), a.el = t.el), !n && a.patchFlag !== -2 && xi(t, a)), a.type === ki && (a.patchFlag === -1 && (a = i[e] = qi(a)), a.el = t.el), a.type === q && !a.el && (a.el = t.el);
	}
}
function Si(e) {
	let t = e.slice(), n = [0], r, i, a, o, s, c = e.length;
	for (r = 0; r < c; r++) {
		let c = e[r];
		if (c !== 0) {
			if (i = n[n.length - 1], e[i] < c) {
				t[r] = i, n.push(r);
				continue;
			}
			for (a = 0, o = n.length - 1; a < o;) s = a + o >> 1, e[n[s]] < c ? a = s + 1 : o = s;
			c < e[n[a]] && (a > 0 && (t[r] = n[a - 1]), n[a] = r);
		}
	}
	for (a = n.length, o = n[a - 1]; a-- > 0;) n[a] = o, o = t[o];
	return n;
}
function Ci(e) {
	let t = e.subTree.component;
	if (t) return t.asyncDep && !t.asyncResolved ? t : Ci(t);
}
function wi(e) {
	if (e) for (let t = 0; t < e.length; t++) e[t].flags |= 8;
}
function Ti(e) {
	if (e.placeholder) return e.placeholder;
	let t = e.component;
	if (t) return Ti(t.subTree);
	let n = e.suspense;
	return n && n.activeBranch ? Ti(n.activeBranch) : null;
}
var Ei = (e) => e.__isSuspense, Di = /* @__PURE__ */ Symbol("_deferredEnter");
function Oi(e, t) {
	t && t.pendingBranch ? d(e) ? t.effects.push(...e) : t.effects.push(e) : vn(e);
}
var K = /* @__PURE__ */ Symbol.for("v-fgt"), ki = /* @__PURE__ */ Symbol.for("v-txt"), q = /* @__PURE__ */ Symbol.for("v-cmt"), Ai = /* @__PURE__ */ Symbol.for("v-stc"), ji = [], J = null;
function Y(e = !1) {
	ji.push(J = e ? null : []);
}
function Mi() {
	ji.pop(), J = ji[ji.length - 1] || null;
}
var Ni = 1;
function Pi(e, t = !1) {
	Ni += e, e < 0 && J && t && (J.hasOnce = !0);
}
function Fi(e) {
	return e.dynamicChildren = Ni > 0 ? J || n : null, Mi(), Ni > 0 && J && J.push(e), e;
}
function X(e, t, n, r, i, a) {
	return Fi(Z(e, t, n, r, i, a, !0));
}
function Ii(e, t, n, r, i) {
	return Fi(Q(e, t, n, r, i, !0));
}
function Li(e) {
	return e ? e.__v_isVNode === !0 : !1;
}
function Ri(e, t) {
	return e.type === t.type && e.key === t.key;
}
var zi = ({ key: e }) => e ?? null, Bi = ({ ref: e, ref_key: t, ref_for: n }) => (typeof e == "number" && (e = "" + e), e == null ? null : g(e) || /* @__PURE__ */ R(e) || h(e) ? {
	i: U,
	r: e,
	k: t,
	f: !!n
} : e);
function Z(e, t = null, n = null, r = 0, i = null, a = e === K ? 0 : 1, o = !1, s = !1) {
	let c = {
		__v_isVNode: !0,
		__v_skip: !0,
		type: e,
		props: t,
		key: t && zi(t),
		ref: t && Bi(t),
		scopeId: Tn,
		slotScopeIds: null,
		children: n,
		component: null,
		suspense: null,
		ssContent: null,
		ssFallback: null,
		dirs: null,
		transition: null,
		el: null,
		anchor: null,
		target: null,
		targetStart: null,
		targetAnchor: null,
		staticCount: 0,
		shapeFlag: a,
		patchFlag: r,
		dynamicProps: i,
		dynamicChildren: null,
		appContext: null,
		ctx: U
	};
	return s ? (Ji(c, n), a & 128 && e.normalize(c)) : n && (c.shapeFlag |= g(n) ? 8 : 16), Ni > 0 && !o && J && (c.patchFlag > 0 || a & 6) && c.patchFlag !== 32 && J.push(c), c;
}
var Q = Vi;
function Vi(e, t = null, n = null, r = 0, i = null, a = !1) {
	if (e && e !== mr || (e = q), Li(e)) {
		let r = Ui(e, t, !0);
		return n && Ji(r, n), Ni > 0 && !a && J && (r.shapeFlag & 6 ? J[J.indexOf(e)] = r : J.push(r)), r.patchFlag = -2, r;
	}
	if (ga(e) && (e = e.__vccOpts), t) {
		t = Hi(t);
		let { class: e, style: n } = t;
		e && !g(e) && (t.class = k(e)), v(n) && (/* @__PURE__ */ Ut(n) && !d(n) && (n = s({}, n)), t.style = de(n));
	}
	let o = g(e) ? 1 : Ei(e) ? 128 : zn(e) ? 64 : v(e) ? 4 : h(e) ? 2 : 0;
	return Z(e, t, n, r, i, o, a, !0);
}
function Hi(e) {
	return e ? /* @__PURE__ */ Ut(e) ? s({}, e) : ei(e) ? s({}, e[fa] || e) : e : null;
}
function Ui(e, t, n = !1, r = !1) {
	let { props: i, ref: a, patchFlag: o, children: s, transition: c } = e, l = t ? Yi(i || {}, t) : i, u = {
		__v_isVNode: !0,
		__v_skip: !0,
		type: e.type,
		props: l,
		key: l && zi(l),
		ref: t && t.ref ? n && a ? d(a) ? a.concat(Bi(t)) : [a, Bi(t)] : Bi(t) : a,
		scopeId: e.scopeId,
		slotScopeIds: e.slotScopeIds,
		children: s,
		target: e.target,
		targetStart: e.targetStart,
		targetAnchor: e.targetAnchor,
		staticCount: e.staticCount,
		shapeFlag: e.shapeFlag,
		patchFlag: t && e.type !== K ? o === -1 ? 16 : o | 16 : o,
		dynamicProps: e.dynamicProps,
		dynamicChildren: e.dynamicChildren,
		appContext: e.appContext,
		dirs: e.dirs,
		transition: c,
		component: e.component,
		suspense: e.suspense,
		ssContent: e.ssContent && Ui(e.ssContent),
		ssFallback: e.ssFallback && Ui(e.ssFallback),
		placeholder: e.placeholder,
		el: e.el,
		anchor: e.anchor,
		ctx: e.ctx,
		ce: e.ce,
		cacheIndex: e.cacheIndex
	};
	return c && r && Un(u, c.clone(u)), u;
}
function Wi(e = " ", t = 0) {
	return Q(ki, null, e, t);
}
function Gi(e = "", t = !1) {
	return t ? (Y(), Ii(q, null, e)) : Q(q, null, e);
}
function Ki(e) {
	return e == null || typeof e == "boolean" ? Q(q) : d(e) ? Q(K, null, e.slice()) : Li(e) ? qi(e) : Q(ki, null, String(e));
}
function qi(e) {
	return e.el === null && e.patchFlag !== -1 || e.memo ? e : Ui(e);
}
function Ji(e, t) {
	let n = 0, { shapeFlag: r } = e;
	if (t == null) t = null;
	else if (d(t)) n = 16;
	else if (typeof t == "object") {
		if (r & 65) {
			let n = t.default;
			n && (n._c && (n._d = !1), Ji(e, n()), n._c && (n._d = !0));
			return;
		}
		{
			n = 32;
			let r = t._;
			!r && !ei(t) ? t._ctx = U : r === 3 && U && (U.slots._ === 1 ? t._ = 1 : (t._ = 2, e.patchFlag |= 1024));
		}
	} else if (h(t)) {
		if (r & 65) {
			Ji(e, { default: t });
			return;
		}
		t = {
			default: t,
			_ctx: U
		}, n = 32;
	} else t = String(t), r & 64 ? (n = 16, t = [Wi(t)]) : n = 8;
	e.children = t, e.shapeFlag |= n;
}
function Yi(...e) {
	let t = {};
	for (let n = 0; n < e.length; n++) {
		let r = e[n];
		for (let e in r) if (e === "class") t.class !== r.class && (t.class = k([t.class, r.class]));
		else if (e === "style") t.style = de([t.style, r.style]);
		else if (a(e)) {
			let n = t[e], i = r[e];
			i && n !== i && !(d(n) && n.includes(i)) ? t[e] = n ? [].concat(n, i) : i : i == null && n == null && !o(e) && (t[e] = i);
		} else e !== "" && (t[e] = r[e]);
	}
	return t;
}
function Xi(e, t, n, r = null) {
	V(e, t, 7, [n, r]);
}
var Zi = /* @__PURE__ */ Fr(), Qi = 0;
function $i() {
	return Qi;
}
function ea(e, n, r) {
	let i = e.type, a = (n ? n.appContext : e.appContext) || Zi, o = {
		uid: Qi++,
		vnode: e,
		type: i,
		parent: n,
		appContext: a,
		root: null,
		next: null,
		subTree: null,
		effect: null,
		update: null,
		job: null,
		scope: new Oe(!0),
		render: null,
		proxy: null,
		exposed: null,
		exposeProxy: null,
		withProxy: null,
		provides: n ? n.provides : Object.create(a.provides),
		ids: n ? n.ids : [
			"",
			0,
			0
		],
		accessCache: null,
		renderCache: [],
		components: null,
		directives: null,
		propsOptions: oi(i, a),
		emitsOptions: Hr(i, a),
		emit: null,
		emitted: null,
		propsDefaults: t,
		inheritAttrs: i.inheritAttrs,
		ctx: t,
		data: t,
		props: t,
		attrs: t,
		slots: t,
		refs: t,
		setupState: t,
		setupContext: null,
		suspense: r,
		suspenseId: r ? r.pendingId : 0,
		asyncDep: null,
		asyncResolved: !1,
		isMounted: !1,
		isUnmounted: !1,
		isDeactivated: !1,
		bc: null,
		c: null,
		bm: null,
		m: null,
		bu: null,
		u: null,
		um: null,
		bum: null,
		da: null,
		a: null,
		rtg: null,
		rtc: null,
		ec: null,
		sp: null
	};
	return o.ctx = { _: o }, o.root = n ? n.root : o, o.emit = Br.bind(null, o), e.ce && e.ce(o), o;
}
var $ = null, ta = () => $ || U, na, ra;
{
	let e = ue(), t = (t, n) => {
		let r;
		return (r = e[t]) || (r = e[t] = []), r.push(n), (e) => {
			r.length > 1 ? r.forEach((t) => t(e)) : r[0](e);
		};
	};
	na = t("__VUE_INSTANCE_SETTERS__", (e) => $ = e), ra = t("__VUE_SSR_SETTERS__", (e) => sa = e);
}
var ia = (e) => {
	let t = $;
	return na(e), e.scope.on(), () => {
		e.scope.off(), na(t);
	};
}, aa = () => {
	$ && $.scope.off(), na(null);
};
function oa(e) {
	return e.vnode.shapeFlag & 4;
}
var sa = !1;
function ca(e, t = !1, n = !1) {
	t && ra(t);
	let { props: r, children: i } = e.vnode, a = oa(e);
	ti(e, r, a, t), mi(e, i, n || t);
	let o = a ? la(e, t) : void 0;
	return t && ra(!1), o;
}
function la(e, t) {
	let n = e.type;
	e.accessCache = /* @__PURE__ */ Object.create(null), e.proxy = new Proxy(e.ctx, yr);
	let { setup: r } = n;
	if (r) {
		Ge();
		let n = e.setupContext = r.length > 1 ? ma(e) : null, i = ia(e), a = an(r, e, 0, [e.props, n]), o = y(a);
		if (Ke(), i(), (o || e.sp) && !Xn(e) && Gn(e), o) {
			if (a.then(aa, aa), t) return a.then((n) => {
				ra(!0);
				try {
					ua(e, n, t);
				} finally {
					ra(!1);
				}
			}).catch((t) => {
				on(t, e, 0, void 0, !0), e.ssrRender = (e, t) => t("<!---->");
			});
			e.asyncDep = a;
		} else ua(e, a, t);
	} else da(e, t);
}
function ua(e, t, n) {
	h(t) ? e.type.__ssrInlineRender ? e.ssrRender = t : e.render = t : v(t) && (e.setupState = Yt(t)), da(e, n);
}
function da(e, t, n) {
	let i = e.type;
	e.render ||= i.render || r;
	{
		let t = ia(e);
		Ge();
		try {
			Sr(e);
		} finally {
			Ke(), t();
		}
	}
}
var fa = /* @__PURE__ */ Symbol(), pa = { get(e, t) {
	return P(e, "get", ""), t === fa ? e : e[t];
} };
function ma(e) {
	return {
		attrs: new Proxy(e.attrs, pa),
		slots: e.slots,
		emit: e.emit,
		expose: (t) => {
			e.exposed = t || {};
		}
	};
}
function ha(e) {
	return e.exposed ? e.exposeProxy ||= new Proxy(Yt(Wt(e.exposed)), {
		get(t, n) {
			if (n in t) return t[n];
			if (n in _r) return _r[n](e);
		},
		has(e, t) {
			return t in e || t in _r;
		}
	}) : e.proxy;
}
function ga(e) {
	return h(e) && "__vccOpts" in e;
}
var _a = (e, t) => /* @__PURE__ */ Zt(e, t, sa), va = "3.5.46", ya = void 0, ba = typeof window < "u" && window.trustedTypes;
if (ba) try {
	ya = /* @__PURE__ */ ba.createPolicy("vue", { createHTML: (e) => e });
} catch {}
var xa = ya ? (e) => ya.createHTML(e) : (e) => e, Sa = "http://www.w3.org/2000/svg", Ca = "http://www.w3.org/1998/Math/MathML", wa = typeof document < "u" ? document : null, Ta = wa && /* @__PURE__ */ wa.createElement("template"), Ea = {
	insert: (e, t, n) => {
		t.insertBefore(e, n || null);
	},
	remove: (e) => {
		let t = e.parentNode;
		t && t.removeChild(e);
	},
	createElement: (e, t, n, r) => {
		let i = t === "svg" ? wa.createElementNS(Sa, e) : t === "mathml" ? wa.createElementNS(Ca, e) : n ? wa.createElement(e, { is: n }) : wa.createElement(e);
		return e === "select" && r && r.multiple != null && i.setAttribute("multiple", r.multiple), i;
	},
	createText: (e) => wa.createTextNode(e),
	createComment: (e) => wa.createComment(e),
	setText: (e, t) => {
		e.nodeValue = t;
	},
	setElementText: (e, t) => {
		e.textContent = t;
	},
	parentNode: (e) => e.parentNode,
	nextSibling: (e) => e.nextSibling,
	querySelector: (e) => wa.querySelector(e),
	setScopeId(e, t) {
		e.setAttribute(t, "");
	},
	insertStaticContent(e, t, n, r, i, a) {
		let o = n ? n.previousSibling : t.lastChild;
		if (i && (i === a || i.nextSibling)) for (; t.insertBefore(i.cloneNode(!0), n), i !== a && (i = i.nextSibling););
		else {
			Ta.innerHTML = xa(r === "svg" ? `<svg>${e}</svg>` : r === "mathml" ? `<math>${e}</math>` : e);
			let i = Ta.content;
			if (r === "svg" || r === "mathml") {
				let e = i.firstChild;
				for (; e.firstChild;) i.appendChild(e.firstChild);
				i.removeChild(e);
			}
			t.insertBefore(i, n);
		}
		return [o ? o.nextSibling : t.firstChild, n ? n.previousSibling : t.lastChild];
	}
}, Da = /* @__PURE__ */ Symbol("_vtc");
function Oa(e, t, n) {
	let r = e[Da];
	r && (t = (t ? [t, ...r] : [...r]).join(" ")), t == null ? e.removeAttribute("class") : n ? e.setAttribute("class", t) : e.className = t;
}
var ka = /* @__PURE__ */ Symbol("_vod"), Aa = /* @__PURE__ */ Symbol("_vsh"), ja = {
	name: "show",
	beforeMount(e, { value: t }, { transition: n }) {
		e[ka] = e.style.display === "none" ? "" : e.style.display, n && t ? n.beforeEnter(e) : Ma(e, t);
	},
	mounted(e, { value: t }, { transition: n }) {
		n && t && n.enter(e);
	},
	updated(e, { value: t, oldValue: n }, { transition: r }) {
		!t != !n && (r ? t ? (r.beforeEnter(e), Ma(e, !0), r.enter(e)) : r.leave(e, () => {
			Ma(e, !1);
		}) : Ma(e, t));
	},
	beforeUnmount(e, { value: t }) {
		Ma(e, t);
	}
};
function Ma(e, t) {
	e.style.display = t ? e[ka] : "none", e[Aa] = !t;
}
var Na = /* @__PURE__ */ Symbol(""), Pa = /(?:^|;)\s*display\s*:/;
function Fa(e, t, n) {
	let r = e.style, i = g(n), a = !1;
	if (n && !i) {
		if (t) {
			if (g(t)) for (let e of t.split(";")) {
				let t = e.slice(0, e.indexOf(":")).trim();
				n[t] ?? La(r, t, "");
			}
			else for (let e in t) n[e] ?? La(r, e, "");
		}
		for (let i in n) {
			i === "display" && (a = !0);
			let o = n[i];
			o == null ? La(r, i, "") : Va(e, i, !g(t) && t ? t[i] : void 0, o) || La(r, i, o);
		}
	} else if (i) {
		if (t !== n) {
			let e = r[Na];
			e && (n += ";" + e), r.cssText = n, a = Pa.test(n);
		}
	} else t && e.removeAttribute("style");
	ka in e && (i && t === n || (e[ka] = a ? r.display : ""), e[Aa] && (r.display = "none"));
}
var Ia = /\s*!important$/;
function La(e, t, n) {
	if (d(n)) n.forEach((n) => La(e, t, n));
	else if (n ??= "", t.startsWith("--")) Ia.test(n) ? e.setProperty(t, n.replace(Ia, ""), "important") : e.setProperty(t, n);
	else {
		let r = Ba(e, t);
		Ia.test(n) ? e.setProperty(E(r), n.replace(Ia, ""), "important") : e[r] = n;
	}
}
var Ra = [
	"Webkit",
	"Moz",
	"ms"
], za = {};
function Ba(e, t) {
	let n = za[t];
	if (n) return n;
	let r = T(t);
	if (r !== "filter" && r in e) return za[t] = r;
	r = ae(r);
	for (let n = 0; n < Ra.length; n++) {
		let i = Ra[n] + r;
		if (i in e) return za[t] = i;
	}
	return t;
}
function Va(e, t, n, r) {
	return e.tagName === "TEXTAREA" && (t === "width" || t === "height") && g(r) && n === r;
}
var Ha = "http://www.w3.org/1999/xlink";
function Ua(e, t, n, r, i, a = _e(t)) {
	r && t.startsWith("xlink:") ? n == null ? e.removeAttributeNS(Ha, t.slice(6, t.length)) : e.setAttributeNS(Ha, t, n) : n == null || a && !ve(n) ? e.removeAttribute(t) : e.setAttribute(t, a ? "" : _(n) ? String(n) : n);
}
function Wa(e, t, n, r, i) {
	if (t === "innerHTML" || t === "textContent") {
		n != null && (e[t] = t === "innerHTML" ? xa(n) : n);
		return;
	}
	let a = e.tagName;
	if (t === "value" && a !== "PROGRESS" && !a.includes("-")) {
		let r = a === "OPTION" ? e.getAttribute("value") || "" : e.value, i = n == null ? e.type === "checkbox" ? "on" : "" : String(n);
		r === i && "_value" in e || (e.value = i), n ?? e.removeAttribute(t), e._value = n;
		return;
	}
	let o = !1;
	if (n === "" || n == null) {
		let r = typeof e[t];
		r === "boolean" ? n = ve(n) : n == null && r === "string" ? (n = "", o = !0) : r === "number" && (n = 0, o = !0);
	}
	try {
		e[t] = n;
	} catch {}
	o && e.removeAttribute(i || t);
}
function Ga(e, t, n, r) {
	e.addEventListener(t, n, r);
}
function Ka(e, t, n, r) {
	e.removeEventListener(t, n, r);
}
var qa = /* @__PURE__ */ Symbol("_vei");
function Ja(e, t, n, r, i = null) {
	let a = e[qa] || (e[qa] = {}), o = a[t];
	if (r && o) o.value = r;
	else {
		let [n, s] = Za(t);
		r ? Ga(e, n, a[t] = to(r, i), s) : o && (Ka(e, n, o, s), a[t] = void 0);
	}
}
var Ya = /(Once|Passive|Capture)$/, Xa = /^on:?(?:Once|Passive|Capture)$/;
function Za(e) {
	let t, n;
	for (; (n = e.match(Ya)) && !Xa.test(e);) t ||= {}, e = e.slice(0, e.length - n[1].length), t[n[1].toLowerCase()] = !0;
	return [e[2] === ":" ? e.slice(3) : E(e.slice(2)), t];
}
var Qa = 0, $a = /* @__PURE__ */ Promise.resolve(), eo = () => Qa ||= ($a.then(() => Qa = 0), Date.now());
function to(e, t) {
	let n = (e) => {
		if (!e._vts) e._vts = Date.now();
		else if (e._vts <= n.attached) return;
		let r = n.value;
		if (d(r)) {
			let n = e.stopImmediatePropagation;
			e.stopImmediatePropagation = () => {
				n.call(e), e._stopped = !0;
			};
			let i = r.slice(), a = [e];
			for (let n = 0; n < i.length && !e._stopped; n++) {
				let e = i[n];
				e && V(e, t, 5, a);
			}
		} else V(r, t, 5, [e]);
	};
	return n.value = e, n.attached = eo(), n;
}
var no = (e) => e.charCodeAt(0) === 111 && e.charCodeAt(1) === 110 && e.charCodeAt(2) > 96 && e.charCodeAt(2) < 123, ro = (e, t, n, r, i, s) => {
	let c = i === "svg";
	t === "class" ? Oa(e, r, c) : t === "style" ? Fa(e, n, r) : a(t) ? o(t) || Ja(e, t, n, r, s) : (t[0] === "." ? (t = t.slice(1), 1) : t[0] === "^" ? (t = t.slice(1), 0) : io(e, t, r, c)) ? (Wa(e, t, r), e.tagName.includes("-") || t !== "value" && t !== "checked" && t !== "selected" || Ua(e, t, r, c, s, t !== "value")) : e._isVueCE && (ao(e, t) || e._def.__asyncLoader && (/[A-Z]/.test(t) || !g(r))) ? Wa(e, T(t), r, s, t) : (t === "true-value" ? e._trueValue = r : t === "false-value" && (e._falseValue = r), Ua(e, t, r, c));
};
function io(e, t, n, r) {
	if (r) return !!(t === "innerHTML" || t === "textContent" || t in e && no(t) && h(n));
	if (t === "spellcheck" || t === "draggable" || t === "translate" || t === "autocorrect" || t === "sandbox" && e.tagName === "IFRAME" || t === "form" || t === "list" && e.tagName === "INPUT" || t === "type" && e.tagName === "TEXTAREA") return !1;
	if (t === "width" || t === "height") {
		let t = e.tagName;
		if (t === "IMG" || t === "VIDEO" || t === "CANVAS" || t === "SOURCE") return !1;
	}
	return no(t) && g(n) ? !1 : t in e;
}
function ao(e, t) {
	let n = e._def.props;
	if (!n) return !1;
	let r = T(t);
	return Array.isArray(n) ? n.some((e) => T(e) === r) : Object.keys(n).some((e) => T(e) === r);
}
var oo = (e) => {
	let t = e.props["onUpdate:modelValue"] || !1;
	return d(t) ? (e) => O(t, e) : t;
};
function so(e) {
	e.target.composing = !0;
}
function co(e) {
	let t = e.target;
	t.composing && (t.composing = !1, t.dispatchEvent(new Event("input")));
}
var lo = /* @__PURE__ */ Symbol("_assign"), uo = /* @__PURE__ */ Symbol("_initialValue");
function fo(e, t, n) {
	return t && (e = e.trim()), n && (e = ce(e)), e;
}
var po = {
	created(e, { modifiers: { lazy: t, trim: n, number: r } }, i) {
		e.parentNode && (e.type === "text" ? e[uo] = e.defaultValue.replace(/[\r\n]/g, "") : e.type === "textarea" && (e[uo] = e.defaultValue.replace(/\r\n?/g, "\n"))), e[lo] = oo(i);
		let a = r || i.props && i.props.type === "number";
		Ga(e, t ? "change" : "input", (t) => {
			t.target.composing || e[lo](fo(e.value, n, a));
		}), (n || a) && Ga(e, "change", () => {
			e.value = fo(e.value, n, a);
		}), t || (Ga(e, "compositionstart", so), Ga(e, "compositionend", co), Ga(e, "change", co));
	},
	mounted(e, { value: t, modifiers: { trim: n, number: r } }) {
		let i = t ?? "", a = e[uo];
		delete e[uo], a !== void 0 && (e.type === "text" || e.type === "textarea") && e.value !== a ? e[lo](fo(e.value, n, r)) : e.value = i;
	},
	beforeUpdate(e, { value: t, oldValue: n, modifiers: { lazy: r, trim: i, number: a } }, o) {
		if (e[lo] = oo(o), e.composing) return;
		let s = (a || e.type === "number") && !/^0\d/.test(e.value) ? ce(e.value) : e.value, c = t ?? "";
		if (s === c) return;
		let l = e.getRootNode();
		(l instanceof Document || l instanceof ShadowRoot) && l.activeElement === e && e.type !== "range" && (r && t === n || i && e.value.trim() === c) || (e.value = c);
	}
}, mo = [
	"ctrl",
	"shift",
	"alt",
	"meta"
], ho = {
	stop: (e) => e.stopPropagation(),
	prevent: (e) => e.preventDefault(),
	self: (e) => e.target !== e.currentTarget,
	ctrl: (e) => !e.ctrlKey,
	shift: (e) => !e.shiftKey,
	alt: (e) => !e.altKey,
	meta: (e) => !e.metaKey,
	left: (e) => "button" in e && e.button !== 0,
	middle: (e) => "button" in e && e.button !== 1,
	right: (e) => "button" in e && e.button !== 2,
	exact: (e, t) => mo.some((n) => e[`${n}Key`] && !t.includes(n))
}, go = (e, t) => {
	if (!e) return e;
	let n = e._withMods ||= {}, r = t.join(".");
	return n[r] || (n[r] = ((n, ...r) => {
		for (let e = 0; e < t.length; e++) {
			let r = ho[t[e]];
			if (r && r(n, t)) return;
		}
		return e(n, ...r);
	}));
}, _o = {
	esc: "escape",
	space: " ",
	up: "arrow-up",
	left: "arrow-left",
	right: "arrow-right",
	down: "arrow-down",
	delete: "backspace"
}, vo = (e, t) => {
	let n = e._withKeys ||= {}, r = t.join(".");
	return n[r] || (n[r] = ((n) => {
		if (!("key" in n)) return;
		let r = E(n.key);
		if (t.some((e) => e === r || _o[e] === r)) return e(n);
	}));
}, yo = /* @__PURE__ */ s({ patchProp: ro }, Ea), bo;
function xo() {
	return bo ||= gi(yo);
}
var So = ((...e) => {
	let t = xo().createApp(...e), { mount: n } = t;
	return t.mount = (e) => {
		let r = wo(e);
		if (!r) return;
		let i = t._component;
		h(i) || i.render || i.template || (i.template = r.innerHTML), r.nodeType === 1 && (r.textContent = "");
		let a = n(r, !1, Co(r));
		return r instanceof Element && (r.removeAttribute("v-cloak"), r.setAttribute("data-v-app", "")), a;
	}, t;
});
function Co(e) {
	if (e instanceof SVGElement) return "svg";
	if (typeof MathMLElement == "function" && e instanceof MathMLElement) return "mathml";
}
function wo(e) {
	return g(e) ? document.querySelector(e) : e;
}
var To = "你是一个简洁、直接的中文助手。回答尽量短，必要时才展开。", Eo = ["user", "assistant"];
function Do(e, t = 40) {
	let n = e.slice(-t), r = 0;
	for (; r < n.length && n[r].role === "assistant";) r += 1;
	return n.slice(r);
}
function Oo(e) {
	return Array.isArray(e) ? Do(e.filter((e) => e && typeof e == "object" && Eo.includes(e.role) && typeof e.content == "string").map(({ role: e, content: t, images: n }) => {
		let r = Array.isArray(n) ? n.filter((e) => e && typeof e.name == "string" && typeof e.mime == "string").map(({ name: e, mime: t }) => ({
			name: e,
			mime: t
		})) : [];
		return r.length > 0 ? {
			role: e,
			content: t,
			images: r
		} : {
			role: e,
			content: t
		};
	})) : [];
}
function ko(e, t, n = 40) {
	return Eo.includes(t.role) ? Do([...e, t], n) : e.slice();
}
var Ao = 16, jo = "新对话", Mo = "以前的对话", No = "图片对话", Po = "[图片]";
function Fo(e) {
	let t = String(e ?? "").trim().replace(/\s+/g, " ");
	if (t === "") return jo;
	let n = Array.from(t);
	return n.length > Ao ? `${n.slice(0, Ao).join("")}…` : t;
}
function Io(e, t) {
	if (e !== jo) return null;
	let n = typeof t.content == "string" ? t.content : "";
	return n.trim() === "" ? Array.isArray(t.images) && t.images.length > 0 ? No : null : Fo(n);
}
function Lo(e, t, n = Ko) {
	return {
		id: e,
		title: jo,
		createdAt: t,
		updatedAt: t,
		assistantId: n
	};
}
function Ro(e, t = null) {
	return Array.isArray(e) ? e.filter((e) => e && typeof e == "object" && typeof e.id == "string" && e.id !== "" && typeof e.title == "string" && Number.isFinite(e.createdAt) && Number.isFinite(e.updatedAt)).map(({ id: e, title: n, createdAt: r, updatedAt: i, files: a, assistantId: o }) => {
		let s = Array.isArray(a) ? a.filter((e) => typeof e == "string" && e !== "") : [], c = {
			id: e,
			title: n,
			createdAt: r,
			updatedAt: i
		};
		return s.length > 0 && (c.files = s), c.assistantId = typeof o == "string" && o !== "" ? o : Ko, t && !t.includes(c.assistantId) && (c.assistantId = Ko), c;
	}).sort((e, t) => t.updatedAt - e.updatedAt).slice(0, 30) : [];
}
function zo(e, t) {
	return e.find((e) => e.id === t) ?? null;
}
function Bo(e, t, n = 30) {
	return e.length >= n ? null : [t, ...e];
}
function Vo(e, t, n) {
	let r = String(n ?? "").trim().replace(/\s+/g, " ");
	return e.map((e) => e.id === t && r !== "" ? {
		...e,
		title: r
	} : e);
}
function Ho(e, t) {
	return e.filter((e) => e.id !== t);
}
function Uo(e, t, n) {
	return e.map((e) => e.id === t ? {
		...e,
		files: n.slice()
	} : e);
}
function Wo(e, t, n) {
	let r = zo(e, t);
	return r ? [{
		...r,
		updatedAt: n
	}, ...e.filter((e) => e.id !== t)] : e.slice();
}
function Go(e, t, n, r) {
	if (Array.isArray(e) && e.length > 0) return null;
	let i = Oo(t);
	return i.length === 0 ? null : {
		conversation: {
			id: n,
			title: Mo,
			createdAt: r,
			updatedAt: r
		},
		messages: i
	};
}
var Ko = "default", qo = {
	id: Ko,
	name: "默认助理",
	prompt: To,
	avatar: null
};
function Jo(e) {
	if (!e || typeof e != "object" || typeof e.id != "string" || e.id === "" || typeof e.name != "string" || e.name.trim() === "" || typeof e.prompt != "string") return null;
	let t = {
		id: e.id,
		name: e.name,
		prompt: e.prompt
	};
	return typeof e.avatar == "string" && e.avatar !== "" && (t.avatar = e.avatar), t;
}
function Yo(e) {
	let t = null, n = [];
	if (Array.isArray(e)) {
		let r = /* @__PURE__ */ new Set();
		for (let i of e) {
			let e = Jo(i);
			e && !r.has(e.id) && (r.add(e.id), e.id === "default" ? t = e : n.push(e));
		}
	}
	return [t ? {
		...qo,
		...t
	} : { ...qo }, ...n].slice(0, 20);
}
function Xo(e, t) {
	return e.find((e) => e.id === t) ?? null;
}
function Zo(e, t, n = 20) {
	return e.length >= n ? null : [...e, t];
}
function Qo(e, t, n) {
	let r = typeof n?.name == "string" && n.name.trim() !== "" ? n.name : null, i = typeof n?.prompt == "string" && n.prompt.trim() !== "" ? n.prompt : null, a = n && (typeof n.avatar == "string" || n.avatar === null) ? n.avatar : void 0;
	return e.map((e) => {
		if (e.id !== t) return e;
		let n = { ...e };
		return r !== null && (n.name = r), i !== null && (n.prompt = i), a !== void 0 && (n.avatar = a), n;
	});
}
function $o(e, t) {
	return t === "default" ? e : e.filter((e) => e.id !== t);
}
function es(e) {
	let t = e instanceof Error ? e.message : String(e ?? "");
	return t.includes("QUOTA_EXCEEDED") ? t.includes("262144") ? "这个会话太长了，删掉些旧消息再试" : "存储空间满了，删掉一些旧会话再试" : "保存失败，稍后再试";
}
function ts(e, t, n = 0) {
	return t ? !1 : n > 0 || typeof e == "string" && e.trim() !== "";
}
var ns = [
	"image/png",
	"image/jpeg",
	"image/webp",
	"image/gif"
];
function rs(e, t) {
	return !e || !ns.includes(e.type) ? "type" : Number(e.size) > 0xa00000 ? "size" : t >= 4 ? "count" : null;
}
function is(e) {
	return e === "type" ? "只支持 PNG / JPEG / WebP / GIF" : e === "size" ? "这张图超过 10MB" : e === "count" ? "最多 4 张" : "这张图加不进来";
}
function as(e, t) {
	let n = Object.values(t || {}).filter((e) => typeof e == "string" && e !== ""), r = String(e ?? "");
	if (n.length === 0) return r;
	let i = n.map((e) => ({
		type: "image_url",
		image_url: { url: e }
	}));
	return r.trim() !== "" && i.push({
		type: "text",
		text: r
	}), i;
}
function os(e, t, n) {
	let r = Array.isArray(e.images) && e.images.length > 0, i = (r ? e.images.slice(0, n) : []).map((e) => t[e.name]).filter((e) => typeof e == "string" && e !== "");
	if (i.length === 0) {
		let t = r && e.content === "" ? Po : e.content;
		return {
			role: e.role,
			content: t
		};
	}
	return {
		role: e.role,
		content: as(e.content, i)
	};
}
function ss(e, t, n = {}, r = To) {
	let i = [...e, t], a = 3, o = 8, s = Array(i.length);
	for (let e = i.length - 1; e >= 0; --e) {
		let t = i[e], r = e === i.length - 1, c = Array.isArray(t.images) ? t.images.length : 0;
		if (c === 0 || !r && (a <= 0 || o <= 0)) {
			s[e] = {
				role: t.role,
				content: t.content
			};
			continue;
		}
		let l = os(t, n, r ? c : Math.min(c, o));
		s[e] = l;
		let u = Array.isArray(l.content) ? l.content.filter((e) => e.type === "image_url").length : 0;
		u !== 0 && (o -= u, --a);
	}
	return [{
		role: "system",
		content: r
	}, ...s];
}
function cs(e) {
	return (e || []).flatMap((e) => Array.isArray(e.images) ? e.images.map((e) => e.name) : []);
}
function ls(e) {
	return cs(e).length;
}
var us = {
	config: "请先在 设置 → 模型 里配置接口地址与 Key",
	auth: "Key 不对或没有权限，去 设置 → 模型 检查",
	"rate-limit": "请求太频繁，稍后再试",
	network: "网络不通，检查代理或接口地址",
	server: "模型服务出错",
	aborted: "已停止"
};
function ds(e, t) {
	return e === "server" && typeof t == "string" && t !== "" ? `模型服务出错：${t}` : us[e] ?? "出错了，稍后再试";
}
function fs(e) {
	return e === "too-many-windows" ? "窗口开太多了，关掉几个再试" : e === "not-supported" ? "这张卡不支持独立窗口" : "打开窗口失败";
}
// plugins-src/chat/images.js
function ps(e) {
	return new Promise((t, n) => {
		let r = new FileReader();
		r.onload = () => t(typeof r.result == "string" ? r.result : ""), r.onerror = () => n(r.error || /* @__PURE__ */ Error("读取图片失败")), r.readAsDataURL(e);
	});
}
async function ms(e, t) {
	try {
		let t = await createImageBitmap(e), n = Math.min(1, 1280 / Math.max(t.width, t.height)), r = Math.max(1, Math.round(t.width * n)), i = Math.max(1, Math.round(t.height * n)), a = document.createElement("canvas");
		a.width = r, a.height = i;
		let o = a.getContext("2d");
		if (!o) throw Error("没有画布");
		return o.fillStyle = "#ffffff", o.fillRect(0, 0, r, i), o.drawImage(t, 0, 0, r, i), typeof t.close == "function" && t.close(), await new Promise((e) => a.toBlob(e, "image/jpeg", .85)) ?? e;
	} catch (n) {
		return t?.warn?.("压缩图片失败，改用原图", n), e;
	}
}
// plugins-src/chat/useChat.js
var hs = "__current__", gs = Symbol("read-failed"), _s = "会话太多了，删掉一些再新建";
function vs(e) {
	let t = !1, n = !1, r = null, i = /* @__PURE__ */ new Map(), a = /* @__PURE__ */ Lt({
		index: [],
		currentId: null,
		history: [],
		draft: "",
		attachments: [],
		busy: !1,
		loading: !0,
		readFailed: !1,
		tail: null,
		notice: "",
		hint: "",
		sideOpen: !1,
		armedId: "",
		renamingId: "",
		lightboxSrc: "",
		entryNote: "",
		assistants: [],
		currentAssistantId: Ko,
		assistantPanelOpen: !1,
		assistantMenuOpen: !1
	}), o = () => crypto.randomUUID();
	function s() {
		return a.busy || a.loading || a.readFailed;
	}
	function c(t = a.index, n = !0) {
		e.services.storage.set("conversations", t).catch((t) => {
			n && (a.notice = es(t)), e.log.warn("保存会话列表失败", t);
		});
	}
	function l() {
		if (!a.currentId) return;
		let t = a.currentId, n = cs(a.history), r = zo(a.index, t);
		(r && Array.isArray(r.files) ? r.files : []).filter((e) => !n.includes(e)).forEach((t) => {
			e.services.files.remove(t).catch((t) => e.log.warn("删除旧图失败", t));
		}), a.index = Uo(Wo(a.index, t, Date.now()), t, n), e.services.storage.set(`conv:${t}`, a.history).catch((t) => {
			a.notice = es(t), e.log.warn("保存聊天记录失败", t);
		}), c();
	}
	async function u(n) {
		let r = [];
		if (cs(n).forEach((e) => {
			!i.has(e) && !r.includes(e) && r.push(e);
		}), r.length === 0) return;
		let o = !1;
		for (let n of r) try {
			let r = await fetch(e.services.files.url(n));
			if (!r.ok) throw Error(`HTTP ${r.status}`);
			let a = await ps(await r.blob());
			if (t) return;
			a !== "" && i.set(n, a);
		} catch (t) {
			o = !0, e.log.warn("读回图片字节失败", t);
		}
		!t && o && (a.hint = "此前的图片仅供查看，继续追问时模型看不到它们。");
	}
	async function d() {
		if (!a.currentId) return;
		let n = a.currentId;
		a.loading = !0, a.readFailed = !1;
		let r = await e.services.storage.get(`conv:${n}`).catch((t) => (e.log.warn("读取聊天记录失败", t), gs));
		t || n !== a.currentId || (r === gs ? (a.loading = !1, a.readFailed = !0, a.history = [], a.tail = null, a.hint = "这段对话读不出来，重新点一下左边的会话再试") : (a.history = Oo(r), a.loading = !1, u(a.history)));
	}
	async function f() {
		let n = await e.services.storage.get("assistants").catch((t) => {
			e.log.warn("读取助理列表失败", t);
		});
		if (t) return;
		a.assistants = Yo(n);
		let r = await e.services.storage.get("conversations").catch((t) => {
			e.log.warn("读取会话列表失败", t);
		});
		if (t) return;
		let i = Ro(r, a.assistants.map((e) => e.id));
		if (i.length === 0) {
			let n = await e.services.storage.get("history").catch(() => void 0);
			if (t) return;
			let r = Go(i, n, o(), Date.now());
			if (r) {
				i = [{
					...r.conversation,
					assistantId: Ko
				}];
				try {
					await e.services.storage.set(`conv:${r.conversation.id}`, r.messages), await e.services.storage.set("conversations", i), await e.services.storage.remove("history");
				} catch (t) {
					a.notice = es(t), e.log.warn("迁移旧对话失败", t);
				}
			}
		}
		if (i.length === 0) {
			let t = Lo(o(), Date.now(), a.currentAssistantId);
			i = [t], c(i, !1), e.services.storage.set(`conv:${t.id}`, []).catch((e) => {
				a.notice = es(e);
			});
		}
		t || (a.index = i, a.currentId = (zo(a.index, a.currentId) || a.index[0]).id, a.currentAssistantId = zo(a.index, a.currentId)?.assistantId ?? "default", await d());
	}
	function p() {
		return Xo(a.assistants, a.currentAssistantId) ?? { ...qo };
	}
	function m(e) {
		if (a.assistantMenuOpen = !1, a.busy || a.loading || !Xo(a.assistants, e) || e === a.currentAssistantId) return;
		let t = a.currentAssistantId;
		a.currentAssistantId = e, a.readFailed = !1, a.tail = null;
		let n = a.index.find((t) => t.assistantId === e);
		if (n) {
			if (n.id === a.currentId) return;
			a.currentId = n.id, a.history = [], a.notice = "", d();
		} else w() || (a.currentAssistantId = t);
	}
	function h() {
		a.assistantMenuOpen = !a.assistantMenuOpen;
	}
	function g() {
		a.assistantMenuOpen = !1;
	}
	function _() {
		a.assistantPanelOpen = !0;
	}
	function v() {
		a.assistantPanelOpen = !1;
	}
	function y() {
		e.services.storage.set("assistants", JSON.parse(JSON.stringify(a.assistants))).catch((t) => {
			a.notice = es(t), e.log.warn("保存助理列表失败", t);
		});
	}
	async function b(t, n) {
		let r = typeof t?.name == "string" ? t.name.trim() : "";
		if (r === "") return !1;
		let i = typeof t?.prompt == "string" ? t.prompt : "", s = Xo(a.assistants, t?.id);
		if (!s) {
			let e = {
				id: o(),
				name: r,
				prompt: i,
				avatar: null
			}, t = Zo(a.assistants, e);
			if (!t) return a.notice = "助理太多了，删掉一些再新建", !1;
			a.assistants = t, s = e;
		}
		if (n) try {
			let t = await ms(n, e.log), r = await e.services.files.save(t, { ext: "jpg" }), i = typeof s.avatar == "string" ? s.avatar : null;
			a.assistants = Qo(a.assistants, s.id, { avatar: r.name }), i && i !== r.name && e.services.files.remove(i).catch((t) => e.log.warn("删除旧头像失败", t));
		} catch (t) {
			e.log.warn("保存头像失败", t);
		}
		return a.assistants = Qo(a.assistants, s.id, {
			name: r,
			prompt: i
		}), y(), a.assistantPanelOpen = !1, !0;
	}
	function x(t) {
		if (t === "default") return;
		let n = Xo(a.assistants, t);
		n && (a.index.filter((e) => e.assistantId === t).forEach((t) => {
			let n = new Set(Array.isArray(t.files) ? t.files : []);
			t.id === a.currentId && cs(a.history).forEach((e) => n.add(e)), n.forEach((t) => {
				e.services.files.remove(t).catch((t) => e.log.warn("删除图片失败", t));
			}), e.services.storage.remove(`conv:${t.id}`).catch((t) => {
				e.log.warn("删除会话失败", t);
			});
		}), typeof n.avatar == "string" && e.services.files.remove(n.avatar).catch((t) => e.log.warn("删除头像失败", t)), a.assistants = $o(a.assistants, t), a.index = a.index.filter((e) => e.assistantId !== t), a.armedId = "", c(), y(), a.currentAssistantId === t && m(Ko));
	}
	function S() {
		a.entryNote = "", e.requestExpand({ title: "聊天" }).then((e) => {
			e.ok || (a.entryNote = fs(e.reason));
		}).catch((t) => {
			a.entryNote = "打开窗口失败", e.log.warn("打开聊天窗口失败", t);
		});
	}
	function C(e) {
		a.busy || a.loading || e === a.currentId && !a.readFailed ? a.sideOpen = !1 : (a.currentId = e, a.history = [], a.readFailed = !1, a.tail = null, a.notice = "", a.sideOpen = !1, d());
	}
	function w() {
		if (a.busy || a.loading) return !1;
		let t = Lo(o(), Date.now(), a.currentAssistantId), n = Bo(a.index, t);
		return n ? (a.index = n, a.currentId = t.id, a.history = [], a.readFailed = !1, a.tail = null, c(), e.services.storage.set(`conv:${t.id}`, []).catch((e) => {
			a.notice = es(e);
		}), a.notice = "", a.sideOpen = !1, !0) : (a.notice = _s, !1);
	}
	function ee(t) {
		if (!a.currentId || s()) return;
		let n = zo(a.index, t), r = new Set(n && Array.isArray(n.files) ? n.files : []);
		if (t === a.currentId && cs(a.history).forEach((e) => r.add(e)), r.forEach((t) => {
			e.services.files.remove(t).catch((t) => e.log.warn("删除图片失败", t));
		}), a.index = Ho(a.index, t), c(), e.services.storage.remove(`conv:${t}`).catch((t) => {
			e.log.warn("删除会话失败", t);
		}), a.currentId === t) {
			let t = a.index[0];
			if (t) a.currentId = t.id;
			else {
				let t = Lo(o(), Date.now(), a.currentAssistantId);
				a.index = Bo(a.index, t) ?? [t], a.currentId = t.id, e.services.storage.set(`conv:${a.currentId}`, []).catch(() => void 0), c();
			}
			a.history = [], a.tail = null, d();
		}
		a.notice = "";
	}
	function te(e) {
		s() || (a.renamingId = e);
	}
	function ne(e, t) {
		a.index = Vo(a.index, e, t), c(), a.renamingId = "";
	}
	function re() {
		a.renamingId = "";
	}
	function T() {
		r &&= (clearTimeout(r), null), a.armedId = "";
	}
	function ie(e) {
		s() || (a.armedId === e ? (T(), e === "__current__" ? ee(a.currentId) : typeof e == "string" && e.startsWith("assist:") ? x(e.slice(7)) : ee(e)) : (T(), a.armedId = e, r = setTimeout(() => T(), 3e3)));
	}
	function E(t) {
		a.attachments = a.attachments.filter((e) => e.name !== t), i.delete(t), e.services.files.remove(t).catch((t) => e.log.warn("删除未发送的图片失败", t));
	}
	async function ae(n) {
		for (let r of Array.from(n || [])) {
			if (t || s()) return;
			let n = rs(r, a.attachments.length);
			if (n) a.hint = is(n);
			else try {
				let n = await ms(r, e.log), o = await e.services.files.save(n, { ext: "jpg" }), s = await ps(n);
				if (t) return;
				a.attachments.push({
					name: o.name,
					mime: o.mime,
					url: o.url,
					dataUrl: s
				}), i.set(o.name, s);
			} catch (t) {
				e.log.warn("添加图片失败", t), a.hint = "这张图加不进来";
			}
		}
	}
	async function oe() {
		let t = a.draft.trim();
		if (s() || !ts(t, a.busy, a.attachments.length)) return;
		let r = a.attachments.map(({ name: e, mime: t }) => ({
			name: e,
			mime: t
		})), o = r.length > 0 ? {
			role: "user",
			content: t,
			images: r
		} : {
			role: "user",
			content: t
		};
		a.attachments.forEach((e) => i.set(e.name, e.dataUrl));
		let c = ss(a.history, o, Object.fromEntries(i), a.currentAssistant().prompt);
		a.draft = "", a.attachments = [], a.tail = null, a.hint = "", a.busy = !0, n = !1, a.history = ko(a.history, o);
		let u = zo(a.index, a.currentId), d = u ? Io(u.title, o) : null;
		d && (a.index = Vo(a.index, a.currentId, d)), l(), a.tail = {
			kind: "streaming",
			text: ""
		};
		let f = "", p = !1, m = !1;
		try {
			for await (let t of e.services.llm.chat({ messages: c })) {
				if (n) {
					m = !0;
					break;
				}
				f += t, a.tail = {
					kind: "streaming",
					text: f
				};
			}
			m && (a.tail = {
				kind: "stopped",
				text: `${f}（已停止）`
			});
		} catch (t) {
			p = !0, a.tail = {
				kind: "error",
				text: ds(t && t.code, t && t.message)
			}, e.log.warn("聊天请求失败", t);
		} finally {
			a.busy = !1, n = !1, m ? a.tail = {
				kind: "stopped",
				text: "（已停止）"
			} : p || (a.tail = null), !p && f !== "" && (a.history = ko(a.history, {
				role: "assistant",
				content: f
			}), l());
		}
	}
	function D() {
		a.busy ? n = !0 : oe();
	}
	function O(e) {
		a.lightboxSrc = e;
	}
	function se() {
		a.lightboxSrc = "";
	}
	function ce() {
		a.sideOpen = !a.sideOpen;
	}
	function le() {
		a.sideOpen = !1;
	}
	function ue(t) {
		return e.services.files.url(t);
	}
	function de() {
		t = !0, n = !0, T(), a.attachments.forEach((t) => {
			e.services.files.remove(t.name).catch(() => void 0);
		}), a.attachments = [];
	}
	return Object.assign(a, {
		locked: s,
		init: f,
		openWindow: S,
		currentAssistant: p,
		switchAssistant: m,
		toggleAssistantMenu: h,
		closeAssistantMenu: g,
		openAssistantPanel: _,
		closeAssistantPanel: v,
		saveAssistant: b,
		removeAssistantById: x,
		switchConversation: C,
		createConversation: w,
		removeConversation: ee,
		beginRename: te,
		commitRename: ne,
		cancelRename: re,
		armDelete: ie,
		disarm: T,
		removeAttachment: E,
		addFiles: ae,
		send: oe,
		onSendClick: D,
		openLightbox: O,
		closeLightbox: se,
		toggleSide: ce,
		closeSide: le,
		fileUrl: ue,
		dispose: de
	}), a;
}
// plugins-src/chat/EntryCard.vue
var ys = { class: "chat-entry-note" }, bs = {
	__name: "EntryCard",
	props: { chat: {
		type: Object,
		required: !0
	} },
	setup(e) {
		return (t, n) => (Y(), X("div", {
			class: "chat-entry",
			onClick: n[0] ||= (t) => e.chat.openWindow()
		}, [
			n[1] ||= Z("div", { class: "chat-entry-icon" }, "💬", -1),
			n[2] ||= Z("p", { class: "chat-entry-title" }, "点击开始聊天", -1),
			n[3] ||= Z("p", { class: "chat-entry-hint" }, "在独立窗口里对话", -1),
			Z("p", ys, A(e.chat.entryNote), 1)
		]));
	}
}, xs = { class: "chat-side-head" }, Ss = { class: "chat-assistant-row" }, Cs = { class: "chat-assistant-avatar" }, ws = ["src"], Ts = { class: "chat-assistant-name" }, Es = {
	key: 0,
	class: "chat-assistant-menu"
}, Ds = ["onClick"], Os = { class: "chat-assistant-avatar" }, ks = ["src"], As = { class: "chat-assistant-name" }, js = { class: "chat-assistant-count" }, Ms = { class: "chat-side-head-row" }, Ns = ["disabled", "title"], Ps = { class: "chat-side-list" }, Fs = ["onClick"], Is = [
	"value",
	"onKeydown",
	"onBlur"
], Ls = ["title", "onDblclick"], Rs = ["onClick"], zs = {
	__name: "SidebarPanel",
	props: { chat: {
		type: Object,
		required: !0
	} },
	setup(e) {
		let t = /* @__PURE__ */ z(""), n = (e) => Array.from(String(e ?? ""))[0] ?? "?";
		return (r, i) => (Y(), X("aside", { class: k(["chat-side", { "is-open": e.chat.sideOpen }]) }, [Z("div", xs, [Z("div", Ss, [
			Z("button", {
				type: "button",
				class: "chat-assistant-btn",
				onClick: i[0] ||= (t) => e.chat.toggleAssistantMenu()
			}, [
				Z("span", Cs, [e.chat.currentAssistant().avatar ? (Y(), X("img", {
					key: 0,
					src: e.chat.fileUrl(e.chat.currentAssistant().avatar),
					alt: ""
				}, null, 8, ws)) : (Y(), X(K, { key: 1 }, [Wi(A(n(e.chat.currentAssistant().name)), 1)], 64))]),
				Z("span", Ts, A(e.chat.currentAssistant().name), 1),
				i[7] ||= Z("span", null, "▾", -1)
			]),
			Z("button", {
				type: "button",
				class: "chat-side-close",
				title: "收起",
				onClick: i[1] ||= (t) => {
					e.chat.sideOpen = !1, e.chat.closeAssistantMenu();
				}
			}, "×"),
			e.chat.assistantMenuOpen ? (Y(), X("div", Es, [(Y(!0), X(K, null, hr(e.chat.assistants, (t) => (Y(), X("div", {
				key: t.id,
				class: k(["chat-assistant-item", { "is-active": t.id === e.chat.currentAssistantId }]),
				onClick: (n) => e.chat.switchAssistant(t.id)
			}, [
				Z("span", Os, [t.avatar ? (Y(), X("img", {
					key: 0,
					src: e.chat.fileUrl(t.avatar),
					alt: ""
				}, null, 8, ks)) : (Y(), X(K, { key: 1 }, [Wi(A(n(t.name)), 1)], 64))]),
				Z("span", As, A(t.name), 1),
				Z("span", js, A(e.chat.index.filter((e) => e.assistantId === t.id).length) + " 条 ", 1)
			], 10, Ds))), 128)), Z("button", {
				type: "button",
				class: "chat-assistant-new",
				onClick: i[2] ||= (t) => {
					e.chat.closeAssistantMenu(), e.chat.openAssistantPanel();
				}
			}, " + 新助理 ")])) : Gi("", !0)
		]), Z("div", Ms, [Z("button", {
			type: "button",
			class: "chat-new",
			disabled: e.chat.locked() || e.chat.index.length >= B(30),
			title: e.chat.index.length >= B(30) ? "会话太多了，删掉一些再新建" : "新对话",
			onClick: i[3] ||= (t) => e.chat.createConversation()
		}, " + 新对话 ", 8, Ns)])]), Z("div", Ps, [(Y(!0), X(K, null, hr(e.chat.index.filter((t) => t.assistantId === e.chat.currentAssistantId), (n) => (Y(), X("div", {
			key: n.id,
			class: k(["chat-side-item", { "is-active": n.id === e.chat.currentId }]),
			onClick: (t) => e.chat.switchConversation(n.id)
		}, [e.chat.renamingId === n.id ? (Y(), X("input", {
			key: 0,
			class: "chat-rename",
			value: n.title,
			ref_for: !0,
			ref: (e) => e && (e.focus(), e.select()),
			onInput: i[4] ||= (e) => t.value = e.target.value,
			onKeydown: [vo(go((r) => e.chat.commitRename(n.id, t.value), ["prevent"]), ["enter"]), i[5] ||= vo(go((t) => e.chat.cancelRename(), ["prevent"]), ["escape"])],
			onBlur: (r) => e.chat.renamingId === n.id && e.chat.commitRename(n.id, t.value),
			onClick: i[6] ||= go(() => {}, ["stop"])
		}, null, 40, Is)) : (Y(), X("span", {
			key: 1,
			class: "chat-side-item-title",
			title: n.title,
			onDblclick: go((r) => {
				t.value = n.title, e.chat.beginRename(n.id);
			}, ["stop"])
		}, A(n.title), 41, Ls)), Z("button", {
			type: "button",
			class: k(["chat-side-item-del", { "is-armed": e.chat.armedId === n.id }]),
			title: "删除对话",
			onClick: go((t) => e.chat.armDelete(n.id), ["stop"])
		}, A(e.chat.armedId === n.id ? "确认删除？" : "×"), 11, Rs)], 10, Fs))), 128))])], 2));
	}
}, Bs = { class: "chat-bubble" }, Vs = {
	key: 0,
	class: "chat-thumbs"
}, Hs = ["onClick"], Us = ["src"], Ws = {
	key: 1,
	class: "chat-text"
}, Gs = {
	__name: "MessageBubble",
	props: {
		message: {
			type: Object,
			required: !0
		},
		chat: {
			type: Object,
			required: !0
		}
	},
	emits: ["zoom"],
	setup(e) {
		return (t, n) => (Y(), X("div", { class: k(["chat-row", `is-${e.message.role}`]) }, [Z("div", Bs, [e.message.images && e.message.images.length > 0 ? (Y(), X("div", Vs, [(Y(!0), X(K, null, hr(e.message.images, (n) => (Y(), X("button", {
			key: n.name,
			type: "button",
			class: "chat-thumb",
			onClick: (r) => t.$emit("zoom", e.chat.fileUrl(n.name))
		}, [Z("img", {
			src: e.chat.fileUrl(n.name),
			alt: ""
		}, null, 8, Us)], 8, Hs))), 128))])) : Gi("", !0), e.message.content === "" ? Gi("", !0) : (Y(), X("div", Ws, A(e.message.content), 1))])], 2));
	}
}, Ks = {
	key: 0,
	class: "chat-empty"
}, qs = {
	key: 1,
	class: "chat-row is-assistant"
}, Js = { class: "chat-text" }, Ys = {
	__name: "MessageList",
	props: { chat: {
		type: Object,
		required: !0
	} },
	setup(e) {
		let t = e, n = /* @__PURE__ */ z(null);
		return Pn(() => [t.chat.history.length, t.chat.tail ? t.chat.tail.text.length : 0], () => {
			mn(() => {
				n.value && (n.value.scrollTop = n.value.scrollHeight);
			});
		}), (t, r) => (Y(), X("div", {
			ref_key: "logEl",
			ref: n,
			class: "chat-log"
		}, [
			e.chat.history.length === 0 && !e.chat.tail ? (Y(), X("p", Ks, "开始聊点什么吧")) : Gi("", !0),
			(Y(!0), X(K, null, hr(e.chat.history, (t, n) => (Y(), Ii(Gs, {
				key: n,
				message: t,
				chat: e.chat,
				onZoom: e.chat.openLightbox
			}, null, 8, [
				"message",
				"chat",
				"onZoom"
			]))), 128)),
			e.chat.tail ? (Y(), X("div", qs, [Z("div", { class: k(["chat-bubble", {
				"is-streaming": e.chat.tail.kind === "streaming",
				"is-error": e.chat.tail.kind === "error"
			}]) }, [Z("div", Js, A(e.chat.tail.text), 1)], 2)])) : Gi("", !0)
		], 512));
	}
}, Xs = { class: "chat-compose" }, Zs = { class: "chat-attach-strip" }, Qs = ["src"], $s = ["onClick"], ec = { class: "chat-compose-row" }, tc = ["disabled"], nc = ["value"], rc = ["title", "disabled"], ic = {
	__name: "ComposeBox",
	props: { chat: {
		type: Object,
		required: !0
	} },
	setup(e) {
		let t = e, n = /* @__PURE__ */ z(null), r = /* @__PURE__ */ z(null);
		Pn(() => t.chat.currentId, () => {
			t.chat.busy || mn(() => r.value?.focus());
		}), Pn(() => t.chat.busy, (e) => {
			e || mn(() => r.value?.focus());
		});
		let i = (e) => {
			let n = Array.from(e.target.files || []);
			e.target.value = "", t.chat.addFiles(n);
		}, a = (e) => {
			e.isComposing || e.keyCode === 229 || e.key !== "Enter" || e.shiftKey || (e.preventDefault(), t.chat.busy || t.chat.send());
		};
		return (t, o) => (Y(), X("div", null, [On(Z("p", { class: "chat-hint" }, A(e.chat.hint), 513), [[ja, e.chat.hint !== ""]]), Z("div", Xs, [On(Z("div", Zs, [(Y(!0), X(K, null, hr(e.chat.attachments, (t) => (Y(), X("div", {
			key: t.name,
			class: "chat-attach"
		}, [Z("img", {
			src: t.url,
			alt: ""
		}, null, 8, Qs), Z("button", {
			type: "button",
			class: "chat-attach-del",
			title: "移除",
			onClick: (n) => e.chat.removeAttachment(t.name)
		}, " × ", 8, $s)]))), 128))], 512), [[ja, e.chat.attachments.length > 0]]), Z("div", ec, [
			Z("button", {
				type: "button",
				class: "chat-plus",
				title: "添加图片",
				disabled: e.chat.locked() || e.chat.attachments.length >= B(4),
				onClick: o[0] ||= (e) => n.value.click()
			}, " + ", 8, tc),
			Z("input", {
				ref_key: "fileInput",
				ref: n,
				type: "file",
				accept: "image/png,image/jpeg,image/webp,image/gif",
				multiple: "",
				hidden: "",
				onChange: i
			}, null, 544),
			Z("textarea", {
				ref_key: "inputEl",
				ref: r,
				class: "chat-input",
				placeholder: "说点什么…",
				rows: "1",
				value: e.chat.draft,
				onInput: o[1] ||= (t) => e.chat.draft = t.target.value,
				onKeydown: a
			}, null, 40, nc),
			Z("button", {
				type: "button",
				class: k(["chat-btn", { "is-stop": e.chat.busy }]),
				title: e.chat.busy ? "停止" : "发送",
				disabled: e.chat.busy ? !1 : e.chat.locked() || !B(ts)(e.chat.draft, e.chat.busy, e.chat.attachments.length),
				onClick: o[2] ||= (t) => e.chat.onSendClick()
			}, A(e.chat.busy ? "■" : "↑"), 11, rc)
		])])]));
	}
}, ac = ["src"], oc = {
	__name: "Lightbox",
	props: { src: {
		type: String,
		default: ""
	} },
	emits: ["close"],
	setup(e, { emit: t }) {
		let n = t, r = (e) => {
			e.key === "Escape" && (e.preventDefault(), n("close"));
		};
		return ar(() => document.addEventListener("keydown", r)), cr(() => document.removeEventListener("keydown", r)), (t, r) => On((Y(), X("div", {
			class: "chat-lightbox",
			onClick: r[0] ||= (e) => n("close")
		}, [Z("img", {
			src: e.src,
			alt: ""
		}, null, 8, ac)], 512)), [[ja, e.src !== ""]]);
	}
}, sc = { class: "chat-assistant-card" }, cc = { class: "chat-assistant-card-head" }, lc = { class: "chat-assistant-rows" }, uc = { class: "chat-assistant-avatar is-lg" }, dc = ["src"], fc = { class: "chat-assistant-name" }, pc = ["onClick"], mc = ["onClick"], hc = ["disabled", "title"], gc = {
	key: 1,
	class: "chat-assistant-form"
}, _c = { class: "chat-assistant-avatar is-xl" }, vc = ["src"], yc = { class: "chat-assistant-form-actions" }, bc = {
	key: 0,
	class: "chat-assistant-form-error"
}, xc = "这张图做不了头像", Sc = {
	__name: "AssistantPanel",
	props: { chat: {
		type: Object,
		required: !0
	} },
	setup(e) {
		let t = e, n = /* @__PURE__ */ z(""), r = /* @__PURE__ */ z(""), i = /* @__PURE__ */ z(""), a = /* @__PURE__ */ z(""), o = /* @__PURE__ */ z(null), s = /* @__PURE__ */ z(null), c = /* @__PURE__ */ z(""), l = _a(() => n.value === "new" ? null : t.chat.assistants.find((e) => e.id === n.value) ?? null);
		Pn(() => t.chat.assistantPanelOpen, (e) => {
			e && u();
		});
		function u() {
			n.value = "", d();
		}
		function d() {
			r.value = "", i.value = "", a.value = "", o.value = null, c.value = "";
		}
		function f(e) {
			n.value = e.id, r.value = e.name, i.value = e.prompt, a.value = "", o.value = null, c.value = "";
		}
		function p() {
			n.value = "new", d();
		}
		function m(e) {
			return n.value === e.id && a.value ? a.value : e.avatar ? t.chat.fileUrl(e.avatar) : "";
		}
		let h = _a(() => a.value ? a.value : l.value?.avatar ? t.chat.fileUrl(l.value.avatar) : ""), g = (e) => Array.from(String(e ?? ""))[0] ?? "?";
		async function _(e) {
			let t = e.target.files?.[0];
			if (e.target.value = "", t) {
				if (rs(t, 0)) c.value = xc;
				else try {
					let e = await ms(t, null);
					a.value = await ps(e), o.value = t, c.value = "";
				} catch {
					c.value = xc;
				}
			}
		}
		async function v() {
			r.value.trim() === "" ? c.value = "给助理起个名字" : await t.chat.saveAssistant({
				id: n.value === "new" ? void 0 : n.value,
				name: r.value,
				prompt: i.value
			}, o.value) ? u() : c.value = t.chat.notice || "保存失败，稍后再试";
		}
		return (t, a) => e.chat.assistantPanelOpen ? (Y(), X("div", {
			key: 0,
			class: "chat-assistant-panel",
			onClick: a[7] ||= go((t) => e.chat.closeAssistantPanel(), ["self"])
		}, [Z("div", sc, [Z("div", cc, [a[8] ||= Z("span", null, "助理管理", -1), Z("button", {
			type: "button",
			class: "chat-assistant-card-close",
			title: "关闭",
			onClick: a[0] ||= (t) => e.chat.closeAssistantPanel()
		}, " × ")]), n.value === "" ? (Y(), X(K, { key: 0 }, [Z("div", lc, [(Y(!0), X(K, null, hr(e.chat.assistants, (t) => (Y(), X("div", {
			key: t.id,
			class: "chat-assistant-manage-row"
		}, [
			Z("span", uc, [m(t) ? (Y(), X("img", {
				key: 0,
				src: m(t),
				alt: ""
			}, null, 8, dc)) : (Y(), X(K, { key: 1 }, [Wi(A(g(t.name)), 1)], 64))]),
			Z("span", fc, A(t.name), 1),
			Z("button", {
				type: "button",
				class: "chat-assistant-edit",
				onClick: (e) => f(t)
			}, "编辑", 8, pc),
			t.id === "default" ? Gi("", !0) : (Y(), X("button", {
				key: 0,
				type: "button",
				class: k(["chat-side-item-del is-visible", { "is-armed": e.chat.armedId === `assist:${t.id}` }]),
				onClick: (n) => e.chat.armDelete(`assist:${t.id}`)
			}, A(e.chat.armedId === `assist:${t.id}` ? "确认删除？" : "删除"), 11, mc))
		]))), 128))]), Z("button", {
			type: "button",
			class: "chat-new",
			disabled: e.chat.assistants.length >= B(20),
			title: e.chat.assistants.length >= B(20) ? "助理太多了，删掉一些再新建" : "新助理",
			onClick: a[1] ||= (e) => p()
		}, " + 新助理 ", 8, hc)], 64)) : (Y(), X("div", gc, [
			Z("div", _c, [h.value ? (Y(), X("img", {
				key: 0,
				src: h.value,
				alt: ""
			}, null, 8, vc)) : (Y(), X(K, { key: 1 }, [Wi(A(g(r.value)), 1)], 64))]),
			Z("button", {
				type: "button",
				class: "chat-assistant-upload",
				onClick: a[2] ||= (e) => s.value.click()
			}, "上传头像"),
			Z("input", {
				ref_key: "fileInput",
				ref: s,
				type: "file",
				accept: "image/*",
				hidden: "",
				onChange: _
			}, null, 544),
			On(Z("input", {
				"onUpdate:modelValue": a[3] ||= (e) => r.value = e,
				class: "chat-rename",
				placeholder: "助理名称"
			}, null, 512), [[po, r.value]]),
			On(Z("textarea", {
				"onUpdate:modelValue": a[4] ||= (e) => i.value = e,
				class: "chat-prompt",
				rows: "5",
				placeholder: "系统提示词：告诉这个助理它是谁、怎么回答"
			}, null, 512), [[po, i.value]]),
			Z("div", yc, [
				Z("button", {
					type: "button",
					class: "chat-btn is-wide",
					onClick: a[5] ||= (e) => v()
				}, "保存"),
				Z("button", {
					type: "button",
					class: "chat-side-close",
					onClick: a[6] ||= (e) => u()
				}, "取消"),
				c.value ? (Y(), X("span", bc, A(c.value), 1)) : Gi("", !0)
			])
		]))])])) : Gi("", !0);
	}
}, Cc = { class: "chat-main" }, wc = { class: "chat-foot" }, Tc = ["disabled"], Ec = { class: "chat-notice" }, Dc = { class: "chat-count" }, Oc = {
	__name: "ChatWindow",
	props: { chat: {
		type: Object,
		required: !0
	} },
	setup(e) {
		let t = e, n = /* @__PURE__ */ z(null);
		ar(() => {
			t.chat.sideOpen = (n.value?.clientWidth ?? 0) >= 760;
		});
		let r = _a(() => {
			let e = ls(t.chat.history);
			return e > 0 ? `${t.chat.history.length} 条 · 图 ${e} 张` : `${t.chat.history.length} 条`;
		}), i = (e) => {
			let n = Array.from(e.clipboardData?.files || []).filter((e) => String(e.type).startsWith("image/"));
			n.length !== 0 && (e.preventDefault(), t.chat.addFiles(n));
		}, a = (e) => {
			Array.from(e.dataTransfer?.types || []).includes("Files") && (e.preventDefault(), e.dataTransfer.dropEffect = "copy");
		}, o = (e) => {
			let n = Array.from(e.dataTransfer?.files || []);
			n.length !== 0 && (e.preventDefault(), t.chat.addFiles(n));
		};
		return (t, s) => (Y(), X("div", {
			ref_key: "shellEl",
			ref: n,
			class: "chat-shell",
			onPaste: i,
			onDragover: a,
			onDrop: o
		}, [
			Q(zs, { chat: e.chat }, null, 8, ["chat"]),
			Z("main", Cc, [
				e.chat.sideOpen ? Gi("", !0) : (Y(), X("button", {
					key: 0,
					type: "button",
					class: "chat-drawer",
					title: "会话列表",
					onClick: s[0] ||= (t) => e.chat.toggleSide()
				}, "☰")),
				Q(Ys, { chat: e.chat }, null, 8, ["chat"]),
				Q(ic, { chat: e.chat }, null, 8, ["chat"]),
				Z("div", wc, [
					Z("button", {
						type: "button",
						class: k(["chat-clear", { "is-armed": e.chat.armedId === B(hs) }]),
						disabled: e.chat.locked(),
						onClick: s[1] ||= (t) => e.chat.armDelete(B("__current__"))
					}, A(e.chat.armedId === B("__current__") ? "确认删除？" : "删除对话"), 11, Tc),
					Z("span", Ec, A(e.chat.notice), 1),
					Z("span", Dc, A(r.value), 1)
				])
			]),
			Q(oc, {
				src: e.chat.lightboxSrc,
				onClose: s[2] ||= (t) => e.chat.closeLightbox()
			}, null, 8, ["src"]),
			Q(Sc, { chat: e.chat }, null, 8, ["chat"])
		], 544));
	}
}, kc = {
	__name: "App",
	props: { ctx: {
		type: Object,
		required: !0
	} },
	setup(e) {
		let t = e, n = vs(t.ctx);
		return ar(() => {
			t.ctx.isExpanded && n.init();
		}), cr(() => n.dispose()), (e, r) => t.ctx.isExpanded ? (Y(), Ii(Oc, {
			key: 1,
			chat: B(n)
		}, null, 8, ["chat"])) : (Y(), Ii(bs, {
			key: 0,
			chat: B(n)
		}, null, 8, ["chat"]));
	}
}, Ac = "chat", jc = "\n.chat-host { height: 100%; }\n.chat-entry {\n  display: flex; flex-direction: column; align-items: center; justify-content: center;\n  gap: 6px; height: 100%; box-sizing: border-box; cursor: pointer;\n  color: var(--dp-color-on-surface); font-family: inherit; text-align: center;\n}\n.chat-entry:hover .chat-entry-title { color: var(--dp-color-primary); }\n.chat-entry-icon { font-size: 26px; line-height: 1; }\n.chat-entry-title { margin: 0; font-size: var(--dp-font-md); font-weight: 600; }\n.chat-entry-hint { margin: 0; font-size: var(--dp-font-xs); color: var(--dp-color-on-surface-variant); }\n.chat-entry-note { margin: 0; font-size: var(--dp-font-xs); color: var(--dp-color-error); }\n\n.chat-shell {\n  position: relative; display: flex; height: 100%; box-sizing: border-box;\n  color: var(--dp-color-on-surface); font-family: inherit;\n}\n.chat-side {\n  width: 220px; flex: none; display: none; flex-direction: column; gap: 8px;\n  padding: 10px 8px; box-sizing: border-box; overflow: hidden;\n  border-right: 1px solid var(--dp-color-outline-variant);\n}\n/* 开合两个宽段统一由 sideOpen 驱动（is-open），窄段只是初始值不同 */\n.chat-side.is-open { display: flex; }\n.chat-side-head { display: flex; flex-direction: column; gap: 6px; }\n.chat-side-head-row { display: flex; }\n.chat-assistant-row { display: flex; align-items: center; gap: 4px; position: relative; }\n.chat-assistant-btn {\n  flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px;\n  border: 1px solid var(--dp-color-outline-variant); border-radius: 10px;\n  background: transparent; color: inherit; font: inherit; font-size: var(--dp-font-sm);\n  padding: 6px 8px; text-align: left; cursor: pointer;\n}\n.chat-assistant-btn:hover { background: var(--dp-color-surface-container-high); }\n.chat-assistant-avatar {\n  width: 20px; height: 20px; flex: none; border-radius: 50%; overflow: hidden;\n  display: flex; align-items: center; justify-content: center;\n  background: var(--dp-color-surface-container-highest); font-size: 11px;\n}\n.chat-assistant-avatar img { width: 100%; height: 100%; object-fit: cover; display: block; }\n.chat-assistant-name {\n  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;\n}\n.chat-side-close {\n  flex: none; width: 28px; height: 28px; border: 0; border-radius: 8px; cursor: pointer;\n  background: transparent; color: inherit; font: inherit; padding: 0;\n}\n.chat-side-close:hover { background: var(--dp-color-surface-container-high); }\n.chat-assistant-menu {\n  position: absolute; top: 100%; left: 0; right: 0; z-index: 4;\n  display: flex; flex-direction: column; gap: 2px; padding: 6px;\n  border-radius: 10px; background: var(--dp-color-surface-container-high);\n  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25); max-height: 240px; overflow-y: auto;\n}\n.chat-assistant-item {\n  display: flex; align-items: center; gap: 8px; padding: 6px 8px;\n  border-radius: 8px; cursor: pointer; font-size: var(--dp-font-sm);\n}\n.chat-assistant-item:hover { background: var(--dp-color-surface-container-low); }\n.chat-assistant-item.is-active { background: var(--dp-color-surface-container-lowest); }\n.chat-assistant-count { margin-left: auto; color: var(--dp-color-on-surface-variant); font-size: var(--dp-font-xs); }\n.chat-assistant-new {\n  border: 0; background: transparent; color: inherit; font: inherit;\n  font-size: var(--dp-font-sm); padding: 6px 8px; border-radius: 8px;\n  text-align: left; cursor: pointer;\n}\n.chat-assistant-new:hover { background: var(--dp-color-surface-container-low); }\n.chat-new {\n  flex: 1; border: 1px solid var(--dp-color-outline-variant); border-radius: 10px;\n  background: transparent; color: inherit; font: inherit; font-size: var(--dp-font-sm);\n  padding: 8px 10px; text-align: left; cursor: pointer;\n}\n.chat-new:hover { background: var(--dp-color-surface-container-high); }\n.chat-new:disabled { opacity: 0.5; cursor: default; }\n.chat-side-list {\n  flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 2px;\n}\n.chat-side-item {\n  display: flex; align-items: center; gap: 4px; padding: 7px 8px;\n  border-radius: 8px; cursor: pointer;\n}\n.chat-side-item:hover { background: var(--dp-color-surface-container-low); }\n.chat-side-item.is-active { background: var(--dp-color-surface-container-high); }\n.chat-side-item-title {\n  flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;\n  font-size: var(--dp-font-sm);\n}\n.chat-side-item-del {\n  flex: none; border: 0; background: transparent; color: inherit; font: inherit;\n  padding: 0 2px; cursor: pointer; opacity: 0; white-space: nowrap;\n}\n.chat-side-item:hover .chat-side-item-del,\n.chat-side-item-del.is-armed { opacity: 1; }\n.chat-side-item-del.is-armed { color: var(--dp-color-error); }\n.chat-rename {\n  width: 100%; min-width: 0; box-sizing: border-box; font: inherit; font-size: var(--dp-font-sm);\n  padding: 2px 4px; border-radius: 6px; outline: none; color: inherit;\n  border: 1px solid var(--dp-color-primary); background: transparent;\n}\n\n.chat-main {\n  flex: 1; min-width: 0; display: flex; flex-direction: column; padding: 0 24px;\n  box-sizing: border-box;\n}\n.chat-drawer {\n  display: block; position: absolute; top: 8px; left: 8px; z-index: 2;\n  width: 32px; height: 32px; border: 0; border-radius: 8px; cursor: pointer;\n  background: var(--dp-color-surface-container-high); color: inherit; font: inherit;\n}\n.chat-log {\n  flex: 1; min-height: 0; overflow-y: auto; width: 100%; max-width: 640px; margin: 0 auto;\n  display: flex; flex-direction: column; gap: 14px; padding: 18px 0 8px; box-sizing: border-box;\n}\n.chat-empty {\n  margin: auto; font-size: var(--dp-font-md); color: var(--dp-color-on-surface-variant);\n}\n.chat-row { display: flex; }\n.chat-row.is-user { justify-content: flex-end; }\n.chat-bubble {\n  max-width: 82%; padding: 10px 14px; border-radius: 16px; white-space: pre-wrap;\n  word-break: break-word; font-size: var(--dp-font-md); line-height: 1.7;\n  background: var(--dp-color-surface-container-high);\n}\n.chat-row.is-user .chat-bubble { background: var(--dp-color-primary); color: var(--dp-color-on-primary); }\n.chat-row.is-assistant .chat-bubble {\n  max-width: 100%; padding: 2px 0; background: transparent; color: inherit;\n}\n.chat-bubble.is-error {\n  background: transparent; border: 1px solid var(--dp-color-error); color: var(--dp-color-error);\n}\n.chat-bubble.is-streaming::after { content: '▍'; animation: chat-blink 1s steps(1) infinite; }\n@keyframes chat-blink { 50% { opacity: 0; } }\n\n.chat-hint, .chat-compose, .chat-foot {\n  width: 100%; max-width: 640px; margin: 0 auto; box-sizing: border-box;\n}\n.chat-hint { font-size: var(--dp-font-xs); color: var(--dp-color-on-surface-variant); padding-bottom: 6px; }\n.chat-compose {\n  display: flex; flex-direction: column; gap: 6px; padding: 8px;\n  border-radius: 18px; background: var(--dp-color-surface-container-high);\n}\n.chat-compose-row { display: flex; align-items: flex-end; gap: 8px; }\n.chat-plus {\n  flex: none; width: 36px; height: 36px; border-radius: 50%; cursor: pointer;\n  border: 1px solid var(--dp-color-outline-variant); background: transparent;\n  color: var(--dp-color-on-surface-variant); font: inherit; font-size: 18px; line-height: 1;\n}\n.chat-plus:disabled { opacity: 0.45; cursor: default; }\n.chat-attach-strip { display: flex; gap: 8px; flex-wrap: wrap; padding: 2px 2px 0; }\n.chat-attach {\n  position: relative; width: 64px; height: 64px; border-radius: 10px; overflow: hidden;\n  background: var(--dp-color-surface-container-highest);\n}\n.chat-attach img { width: 100%; height: 100%; object-fit: cover; display: block; }\n.chat-attach-del {\n  position: absolute; top: 2px; right: 2px; width: 18px; height: 18px; padding: 0;\n  border: 0; border-radius: 50%; cursor: pointer; font: inherit; font-size: 11px; line-height: 1;\n  background: var(--dp-color-on-surface); color: var(--dp-color-surface);\n}\n.chat-thumbs { display: flex; gap: 8px; flex-wrap: wrap; }\n.chat-thumb {\n  width: 104px; height: 104px; padding: 0; border: 0; border-radius: 10px; overflow: hidden;\n  cursor: zoom-in; background: var(--dp-color-surface-container-highest);\n}\n.chat-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }\n.chat-text { white-space: pre-wrap; }\n.chat-lightbox {\n  position: fixed; inset: 0; z-index: 10; display: flex; align-items: center;\n  justify-content: center; padding: 24px; cursor: zoom-out;\n  background: rgba(0, 0, 0, 0.72);\n}\n.chat-lightbox[hidden] { display: none; }\n.chat-lightbox img { max-width: 100%; max-height: 100%; border-radius: 8px; }\n\n.chat-assistant-panel {\n  position: fixed; inset: 0; z-index: 10; display: flex; align-items: center;\n  justify-content: center; padding: 24px; cursor: default;\n  background: rgba(0, 0, 0, 0.72);\n}\n.chat-assistant-card {\n  width: min(480px, 92%); max-height: 86%; overflow-y: auto; box-sizing: border-box;\n  display: flex; flex-direction: column; gap: 12px; padding: 16px;\n  border-radius: 14px; background: var(--dp-color-surface); color: var(--dp-color-on-surface);\n}\n.chat-assistant-card-head {\n  display: flex; align-items: center; justify-content: space-between;\n  font-size: var(--dp-font-md); font-weight: 600;\n}\n.chat-assistant-card-close {\n  width: 28px; height: 28px; border: 0; border-radius: 8px; cursor: pointer;\n  background: transparent; color: inherit; font: inherit; padding: 0;\n}\n.chat-assistant-card-close:hover { background: var(--dp-color-surface-container-high); }\n.chat-assistant-rows { display: flex; flex-direction: column; gap: 4px; }\n.chat-assistant-manage-row {\n  display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 8px;\n}\n.chat-assistant-manage-row:hover { background: var(--dp-color-surface-container-low); }\n.chat-assistant-avatar.is-lg { width: 32px; height: 32px; font-size: 14px; }\n.chat-assistant-avatar.is-xl { width: 64px; height: 64px; font-size: 24px; }\n.chat-assistant-edit {\n  flex: none; border: 0; background: transparent; color: inherit; font: inherit;\n  font-size: var(--dp-font-sm); cursor: pointer; padding: 4px 6px; border-radius: 6px;\n}\n.chat-assistant-edit:hover { background: var(--dp-color-surface-container-high); }\n.chat-side-item-del.is-visible { opacity: 1; }\n.chat-assistant-form { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }\n.chat-assistant-upload {\n  border: 1px solid var(--dp-color-outline-variant); border-radius: 8px;\n  background: transparent; color: inherit; font: inherit; font-size: var(--dp-font-sm);\n  padding: 5px 10px; cursor: pointer;\n}\n.chat-assistant-upload:hover { background: var(--dp-color-surface-container-high); }\n.chat-prompt {\n  width: 100%; box-sizing: border-box; resize: vertical; min-height: 80px;\n  border: 1px solid var(--dp-color-outline-variant); border-radius: 8px;\n  background: transparent; color: inherit; font: inherit; font-size: var(--dp-font-sm);\n  line-height: 1.6; padding: 8px; outline: none;\n}\n.chat-assistant-form-actions { display: flex; align-items: center; gap: 8px; width: 100%; }\n.chat-assistant-form-error {\n  color: var(--dp-color-error); font-size: var(--dp-font-xs);\n  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;\n}\n.chat-btn.is-wide { width: auto; padding: 0 18px; border-radius: 10px; }\n.chat-input {\n  flex: 1; min-width: 0; min-height: 32px; max-height: 120px; resize: none;\n  border: 0; background: transparent; color: inherit; font: inherit;\n  font-size: var(--dp-font-md); line-height: 1.6; padding: 6px 4px; outline: none;\n}\n.chat-input::placeholder { color: var(--dp-color-on-surface-variant); }\n.chat-btn {\n  flex: none; width: 36px; height: 36px; border: 0; border-radius: 50%; cursor: pointer;\n  font: inherit; font-size: var(--dp-font-md); font-weight: 600;\n  background: var(--dp-color-primary); color: var(--dp-color-on-primary);\n}\n.chat-btn:disabled {\n  background: var(--dp-color-surface-container-highest);\n  color: var(--dp-color-on-surface-variant); cursor: default;\n}\n.chat-btn.is-stop { background: var(--dp-color-on-surface); color: var(--dp-color-surface); }\n\n.chat-foot {\n  display: flex; justify-content: space-between; align-items: center; gap: 12px;\n  padding: 8px 0 10px; font-size: var(--dp-font-xs); color: var(--dp-color-on-surface-variant);\n}\n.chat-clear {\n  border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; padding: 0;\n}\n.chat-clear:hover, .chat-clear.is-armed { color: var(--dp-color-error); }\n.chat-count { margin-left: auto; }\n.chat-notice { color: var(--dp-color-error); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n\n@media (max-width: 759px) {\n  .chat-side {\n    position: absolute; top: 0; bottom: 0; left: 0; z-index: 3;\n    background: var(--dp-color-surface);\n  }\n  .chat-main { padding-top: 40px; }\n}\n", Mc = { mount(e, t) {
	let n = document.createElement("style");
	n.textContent = jc;
	let r = document.createElement("div");
	r.className = "chat-host", e.append(n, r);
	let i = So(kc, { ctx: t });
	return i.mount(r), () => {
		i.unmount(), n.remove(), r.remove();
	};
} };
function Nc(e) {
	e.registerCard(Ac, Mc), e.log.info("聊天已激活");
}
export { Nc as activate };
