"""Admin queries run inside the authenticated account service transaction."""
from datetime import datetime, timezone, timedelta
import time


def admin_request(db, user, action, data, ip, Failure, role_for):
    now = datetime.now(timezone.utc)
    uid = user["id"]
    operator = role_for(user["username"]) == "operator"
    target = data.get("target")
    if action == "admin-action":
        op, reason = data.get("action"), data.get("reason")
        if op not in ("ban", "unban", "kick") or not isinstance(reason, str) or not 1 <= len(reason.strip()) <= 100:
            raise Failure(400, "请选择操作并填写 1 至 100 字的原因")
        if not isinstance(target, str) or not db.execute("SELECT 1 FROM users WHERE id=?", (target,)).fetchone():
            raise Failure(404, "用户不存在")
        if target == uid or db.execute("SELECT 1 FROM admin_roles WHERE user_id=?", (target,)).fetchone():
            raise Failure(403, "不能对管理员执行该操作")
        if op != "kick":
            sql = "INSERT OR IGNORE INTO banned_users(user_id) VALUES(?)" if op == "ban" else "DELETE FROM banned_users WHERE user_id=?"
            if not db.execute(sql, (target,)).rowcount:
                raise Failure(409, "用户状态已改变，请刷新")
        if op != "unban":
            db.execute("DELETE FROM sessions WHERE user_id=?", (target,))
        db.execute("""INSERT INTO admin_audit(actor_id,target_id,action,reason,ip,created_at)
                      VALUES(?,?,?,?,?,?)""", (uid, target, op, reason.strip(), ip, now.isoformat()))
        return {"ok": True}

    view = data.get("view", "overview")
    if operator and view not in ("users", "logins", "detail"):
        raise Failure(403, "运营管理员无此权限")
    if view == "overview":
        today = now.astimezone(timezone(timedelta(hours=8))).date()
        days = [(today - timedelta(days=i)).isoformat() for i in reversed(range(7))]
        def counts(table, expression):
            return dict(db.execute(f"""SELECT date(created_at,'+8 hours') day, count({expression})
                                        FROM {table} WHERE date(created_at,'+8 hours')>=? GROUP BY day""", (days[0],)))
        reg, visits = counts("users", "*"), counts("login_events", "DISTINCT user_id")
        trend = [dict(day=d, registrations=reg.get(d, 0), active=visits.get(d, 0)) for d in days]
        stats = dict(db.execute("""SELECT (SELECT COUNT(*) FROM users) users,
            (SELECT COUNT(*) FROM banned_users) banned,
            (SELECT COUNT(DISTINCT user_id) FROM login_events WHERE date(created_at,'+8 hours')>=?) active""", (days[0],)).fetchone())
        stats["today"] = reg.get(days[-1], 0)
        return dict(stats=stats, trend=trend)

    queries = {
        "users": ("""u.id, u.username email, COALESCE(p.nickname,'') nickname, u.channel,u.created_at created,
            m.invite_code inviteCode,m.channel_code partnerCode,m.clicks partnerClicks,m.last_click lastClick,
            (SELECT username FROM users WHERE id=m.inviter_id) invitedBy,
            (SELECT COUNT(*) FROM partner_members WHERE inviter_id=u.id) invited,
            EXISTS(SELECT 1 FROM verified_email WHERE user_id=u.id AND address=u.username) verified,
            EXISTS(SELECT 1 FROM admin_roles WHERE user_id=u.id) admin,
            EXISTS(SELECT 1 FROM banned_users WHERE user_id=u.id) banned,
            (SELECT MAX(created_at) FROM login_events WHERE user_id=u.id) lastLogin,
            (SELECT COUNT(*) FROM sessions WHERE user_id=u.id AND expires>?) sessions""",
            "users u LEFT JOIN rental_profiles p ON u.id=p.user_id LEFT JOIN partner_members m ON m.user_id=u.id", "u.rowid"),
        "logins": ("u.username email,t.created_at at,t.agent,t.ip,t.action event",
                   "login_events t JOIN users u ON u.id=t.user_id", "t.rowid"),
        "audit": ("a.username actor,u.username email,t.created_at at,t.ip,t.action,t.reason",
                  "admin_audit t JOIN users u ON u.id=t.target_id JOIN users a ON a.id=t.actor_id", "t.rowid"),
    }
    page, q = data.get("page", 1), data.get("q", "")
    if type(page) is not int or not 1 <= page <= 1000000 or not isinstance(q,str) or len(q)>254:
        raise Failure(400, "页码或搜索条件无效")

    def select(kind, detail=False):
        columns, tables, order = queries[kind]
        where, params = "", ()
        if detail:
            where, params = " WHERE u.id=?", (target,)
        elif kind == "users" and q.strip():
            where = " WHERE instr(lower(u.username),?) OR instr(lower(p.nickname),?) OR instr(lower(u.id),?) OR m.invite_code=upper(?) OR m.channel_code=upper(?)"
            params = (q.strip().lower(),)*5
        size = 5 if detail else 15
        args = ((time.time(),) if kind == "users" else ()) + params + (size, 0 if detail else (page-1)*size)
        rows = [dict(r) for r in db.execute(f"SELECT {columns} FROM {tables}{where} ORDER BY {order} DESC LIMIT ? OFFSET ?", args)]
        for row in rows:
            if kind == "users" and row["admin"]:
                row["adminRole"] = role_for(row["email"])
            for key in ("verified","admin","banned"):
                if key in row:
                    row[key] = bool(row[key])
        if detail:
            return rows
        total = db.execute(f"SELECT COUNT(*) FROM {tables}{where}", params).fetchone()[0]
        return dict(rows=rows, total=total, page=page, size=size)

    if view == "detail":
        profiles = select("users", True) if isinstance(target,str) else []
        if not profiles:
            raise Failure(404, "用户不存在")
        kinds = ("logins",)
        return {"profile": profiles[0], **{k:select(k,True) for k in kinds}}
    if not isinstance(view,str) or view not in queries:
        raise Failure(400, "未知管理页面")
    return select(view)
