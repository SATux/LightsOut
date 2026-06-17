"""Async SQLite repository with connection management, schema initialization, and base CRUD operations."""

from typing import Any, Dict, List, Optional, Tuple

import aiosqlite

from app.config import get_settings
from app.models.db_models import ALL_INDEXES, ALL_TABLES


class Database:
    """Async SQLite database manager with connection reuse and schema initialization."""

    def __init__(self, db_path: Optional[str] = None) -> None:
        self._db_path = db_path or get_settings().DB_PATH
        self._connection: Optional[aiosqlite.Connection] = None

    async def connect(self) -> aiosqlite.Connection:
        """Get or create a database connection with WAL mode and foreign keys enabled."""
        if self._connection is None:
            self._connection = await aiosqlite.connect(self._db_path)
            self._connection.row_factory = aiosqlite.Row
            await self._connection.execute("PRAGMA journal_mode=WAL;")
            await self._connection.execute("PRAGMA foreign_keys=ON;")
        return self._connection

    async def close(self) -> None:
        """Close the database connection."""
        if self._connection is not None:
            await self._connection.close()
            self._connection = None

    async def init_db(self) -> None:
        """Create all tables and indexes defined in the schema."""
        conn = await self.connect()
        for table_sql in ALL_TABLES:
            await conn.execute(table_sql)
        for index_sql in ALL_INDEXES:
            await conn.execute(index_sql)
        await conn.commit()

    # ---- Base CRUD Operations ----

    async def insert(
        self,
        table: str,
        data: Dict[str, Any],
    ) -> int:
        """Insert a single row into the specified table.

        Args:
            table: The table name.
            data: A dictionary of column names to values.

        Returns:
            The rowid of the inserted row.
        """
        conn = await self.connect()
        columns = ", ".join(data.keys())
        placeholders = ", ".join("?" for _ in data)
        sql = f"INSERT OR REPLACE INTO {table} ({columns}) VALUES ({placeholders})"
        cursor = await conn.execute(sql, list(data.values()))
        await conn.commit()
        return cursor.lastrowid  # type: ignore[return-value]

    async def bulk_insert(
        self,
        table: str,
        rows: List[Dict[str, Any]],
    ) -> int:
        """Insert multiple rows into the specified table.

        Args:
            table: The table name.
            rows: A list of dictionaries, each mapping column names to values.

        Returns:
            The number of rows inserted.
        """
        if not rows:
            return 0

        conn = await self.connect()
        columns = ", ".join(rows[0].keys())
        placeholders = ", ".join("?" for _ in rows[0])
        sql = f"INSERT OR REPLACE INTO {table} ({columns}) VALUES ({placeholders})"
        values = [list(row.values()) for row in rows]
        await conn.executemany(sql, values)
        await conn.commit()
        return len(rows)

    async def query(
        self,
        table: str,
        filters: Optional[Dict[str, Any]] = None,
        order_by: Optional[str] = None,
        limit: Optional[int] = None,
        offset: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """Query rows from a table with optional filters, ordering, and pagination.

        Args:
            table: The table name.
            filters: A dictionary of column=value equality filters.
            order_by: SQL ORDER BY clause (e.g., "date DESC").
            limit: Maximum number of rows to return.
            offset: Number of rows to skip.

        Returns:
            A list of dictionaries representing the matching rows.
        """
        conn = await self.connect()
        sql = f"SELECT * FROM {table}"
        params: List[Any] = []

        if filters:
            conditions = []
            for col, val in filters.items():
                conditions.append(f"{col} = ?")
                params.append(val)
            sql += " WHERE " + " AND ".join(conditions)

        if order_by:
            sql += f" ORDER BY {order_by}"

        if limit is not None:
            sql += " LIMIT ?"
            params.append(limit)

        if offset is not None:
            sql += " OFFSET ?"
            params.append(offset)

        cursor = await conn.execute(sql, params)
        rows = await cursor.fetchall()
        return [dict(row) for row in rows]

    async def query_raw(
        self,
        sql: str,
        params: Optional[Tuple[Any, ...]] = None,
    ) -> List[Dict[str, Any]]:
        """Execute a raw SQL query and return results as dictionaries.

        Args:
            sql: The raw SQL query string.
            params: Optional tuple of query parameters.

        Returns:
            A list of dictionaries representing the result rows.
        """
        conn = await self.connect()
        cursor = await conn.execute(sql, params or ())
        rows = await cursor.fetchall()
        return [dict(row) for row in rows]

    async def count(
        self,
        table: str,
        filters: Optional[Dict[str, Any]] = None,
    ) -> int:
        """Count rows in a table with optional filters.

        Args:
            table: The table name.
            filters: A dictionary of column=value equality filters.

        Returns:
            The count of matching rows.
        """
        conn = await self.connect()
        sql = f"SELECT COUNT(*) as cnt FROM {table}"
        params: List[Any] = []

        if filters:
            conditions = []
            for col, val in filters.items():
                conditions.append(f"{col} = ?")
                params.append(val)
            sql += " WHERE " + " AND ".join(conditions)

        cursor = await conn.execute(sql, params)
        row = await cursor.fetchone()
        return row["cnt"] if row else 0  # type: ignore[index]

    async def delete(
        self,
        table: str,
        filters: Dict[str, Any],
    ) -> int:
        """Delete rows from a table matching the given filters.

        Args:
            table: The table name.
            filters: A dictionary of column=value equality filters. Must not be empty.

        Returns:
            The number of rows deleted.
        """
        if not filters:
            raise ValueError("Filters must not be empty for delete operations.")

        conn = await self.connect()
        conditions = []
        params: List[Any] = []
        for col, val in filters.items():
            conditions.append(f"{col} = ?")
            params.append(val)

        sql = f"DELETE FROM {table} WHERE " + " AND ".join(conditions)
        cursor = await conn.execute(sql, params)
        await conn.commit()
        return cursor.rowcount

    async def execute(self, sql: str, params: Optional[Tuple[Any, ...]] = None) -> None:
        """Execute a raw SQL statement (for DDL or custom writes).

        Args:
            sql: The SQL statement to execute.
            params: Optional tuple of parameters.
        """
        conn = await self.connect()
        await conn.execute(sql, params or ())
        await conn.commit()


# Module-level singleton for application-wide use
_db: Optional[Database] = None


def get_database(db_path: Optional[str] = None) -> Database:
    """Get or create the module-level Database singleton.

    Args:
        db_path: Optional override for the database file path.

    Returns:
        The Database singleton instance.
    """
    global _db
    if _db is None:
        _db = Database(db_path=db_path)
    return _db


async def init_db(db_path: Optional[str] = None) -> Database:
    """Initialize the database: create tables and indexes.

    Args:
        db_path: Optional override for the database file path.

    Returns:
        The initialized Database instance.
    """
    db = get_database(db_path=db_path)
    await db.init_db()
    return db


async def close_db() -> None:
    """Close the database connection and reset the singleton."""
    global _db
    if _db is not None:
        await _db.close()
        _db = None
