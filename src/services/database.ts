import type { ImportProgressFn, ImportStepId } from './importProgress';
import * as SQLite from 'expo-sqlite';
import * as FileSystem from 'expo-file-system/legacy';
import { Event, Participant, Expense, EventParticipant, Split, Payment, Activity, ActivityTemplate } from '../types';
import { asLocalOwner } from '../utils/ownership';
import { IDatabaseService } from './IDatabaseService';
import { generateId, deterministicId } from '../utils/uuid';
import { hashPassword, isHashed, checkStoredPassword } from '../utils/passwordHash';
import { byName } from '../utils/sortByName';

class DatabaseService implements IDatabaseService {
  private db: SQLite.SQLiteDatabase | null = null;
  private isInitialized: boolean = false;
  private initPromise: Promise<void> | null = null;

  private async ensureInitialized(): Promise<void> {
    if (this.isInitialized && this.db) {
      return;
    }
    
    if (this.initPromise) {
      await this.initPromise;
      return;
    }
    
    throw new Error('Database not initialized. Call init() first.');
  }

  async init() {
    // If already initializing, wait for it
    if (this.initPromise) {
      return this.initPromise;
    }
    
    // If already initialized, return
    if (this.isInitialized && this.db) {
      console.log('ℹ️ Database already initialized');
      return Promise.resolve();
    }
    
    this.initPromise = this._initInternal();
    await this.initPromise;
    this.initPromise = null;
  }

  private async _initInternal() {
    try {
      console.log('🔄 Initializing database...');
      this.db = await SQLite.openDatabaseAsync('splitsmart.db');
      
      if (!this.db) {
        throw new Error('Failed to open database');
      }
      
      console.log('✅ Database opened, creating tables...');
      await this.createTables();
      
      console.log('✅ Tables created, running migrations...');
      await this.runMigrations();
      
      // Habilitar foreign keys (imprescindible para que los CASCADE funcionen)
      await this.db.execAsync('PRAGMA foreign_keys = ON');

      // Test query to verify database is working
      console.log('🧪 Testing database connection...');
      await this.db.getAllAsync('SELECT 1 as test');
      
      // Verify settlements table exists (tabla principal post-migración)
      console.log('🔍 Verifying database schema...');
      const settlementsInfo = await this.db.getAllAsync('PRAGMA table_info(settlements)');
      
      if (settlementsInfo.length === 0) {
        console.log('⚠️ Settlements table missing, running createTables...');
        await this.createTables();
      }
      
      this.isInitialized = true;
      console.log('✅ Database initialized and tested successfully');

      // Migración one-time: normalizar IDs legacy (Date.now()_random) → UUID v4.
      // Necesaria para que el push a Supabase (columnas UUID) no falle.
      try {
        await this.migrateLegacyIdsToUuid();
      } catch (migErr) {
        console.warn('⚠️ Migración de IDs legacy (SQLite) falló:', migErr);
      }
    } catch (error) {
      this.isInitialized = false;
      console.error('❌ Database initialization error:', error);
      console.error('❌ Attempting to recover...');
      
      // Try to recover by deleting and recreating
      try {
        await SQLite.deleteDatabaseAsync('splitsmart.db');
        console.log('🗑️ Deleted corrupted database');
        
        this.db = await SQLite.openDatabaseAsync('splitsmart.db');
        await this.createTables();
        await this.runMigrations();
        
        this.isInitialized = true;
        console.log('✅ Database recovered successfully');
      } catch (recoveryError) {
        this.isInitialized = false;
        console.error('❌ Failed to recover database:', recoveryError);
        throw recoveryError;
      }
    }
  }

  private async migrateLegacyIdsToUuid(): Promise<void> {
    if (!this.db) return;
    const db = this.db;
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const isUuid = (v: any): boolean => typeof v === 'string' && UUID_RE.test(v);

    // Paso 1: mapa old→new para entidades referenciadas por FK
    // (events, participants, expenses). Sus PKs se propagan a las columnas FK.
    const idMap = new Map<string, string>();
    for (const table of ['events', 'participants', 'expenses'] as const) {
      const rows = (await db.getAllAsync(`SELECT id FROM ${table}`)) as any[];
      for (const r of rows) {
        if (r && typeof r.id === 'string' && !isUuid(r.id)) {
          idMap.set(r.id, generateId());
        }
      }
    }

    // Paso 2: PKs propios (no referenciados por FK) que igual deben ser UUID
    // para poder subirse a Supabase. consolidation_assignments usa PK INTEGER
    // autoincrement → se conserva.
    const childPkTables = ['event_participants', 'splits', 'expense_payers', 'settlements'] as const;
    const childRemaps: Array<{ table: string; oldId: string; newId: string }> = [];
    for (const table of childPkTables) {
      const rows = (await db.getAllAsync(`SELECT id FROM ${table}`)) as any[];
      for (const r of rows) {
        if (r && typeof r.id === 'string' && !isUuid(r.id)) {
          childRemaps.push({ table, oldId: r.id, newId: generateId() });
        }
      }
    }

    if (idMap.size === 0 && childRemaps.length === 0) {
      return; // nada legacy que migrar
    }

    // PRAGMA foreign_keys NO puede cambiarse dentro de una transacción → se
    // deshabilita antes, se migra dentro de la transacción y se reactiva después.
    await db.execAsync('PRAGMA foreign_keys = OFF');
    try {
      await db.withTransactionAsync(async () => {
        for (const [oldId, newId] of idMap.entries()) {
          // PKs de entidades referenciadas
          await db.runAsync('UPDATE events SET id = ? WHERE id = ?', [newId, oldId]);
          await db.runAsync('UPDATE participants SET id = ? WHERE id = ?', [newId, oldId]);
          await db.runAsync('UPDATE expenses SET id = ? WHERE id = ?', [newId, oldId]);

          // FK event_id
          await db.runAsync('UPDATE expenses SET event_id = ? WHERE event_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE event_participants SET event_id = ? WHERE event_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE settlements SET event_id = ? WHERE event_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE consolidation_assignments SET event_id = ? WHERE event_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE event_shares SET event_id = ? WHERE event_id = ?', [newId, oldId]);

          // FK participant_id / payer / debtor / from / to / parent
          await db.runAsync('UPDATE expenses SET payer_id = ? WHERE payer_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE event_participants SET participant_id = ? WHERE participant_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE event_participants SET parent_participant_id = ? WHERE parent_participant_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE splits SET participant_id = ? WHERE participant_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE expense_payers SET participant_id = ? WHERE participant_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE settlements SET from_participant_id = ? WHERE from_participant_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE settlements SET to_participant_id = ? WHERE to_participant_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE consolidation_assignments SET payer_id = ? WHERE payer_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE consolidation_assignments SET debtor_id = ? WHERE debtor_id = ?', [newId, oldId]);

          // FK expense_id
          await db.runAsync('UPDATE splits SET expense_id = ? WHERE expense_id = ?', [newId, oldId]);
          await db.runAsync('UPDATE expense_payers SET expense_id = ? WHERE expense_id = ?', [newId, oldId]);
        }

        // PKs propios no referenciados
        for (const { table, oldId, newId } of childRemaps) {
          await db.runAsync(`UPDATE ${table} SET id = ? WHERE id = ?`, [newId, oldId]);
        }
      });
    } finally {
      await db.execAsync('PRAGMA foreign_keys = ON');
    }

    console.log(
      `🔧 Migración IDs legacy → UUID (SQLite): ${idMap.size} entidades + ${childRemaps.length} filas hijas normalizadas`
    );
  }

  private async runMigrations() {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Migration: Add is_paid column to splits table if it doesn't exist
      try {
        await this.db.execAsync('ALTER TABLE splits ADD COLUMN is_paid INTEGER DEFAULT 0');
        console.log('✅ Migration: Added is_paid column to splits table');
      } catch (error: any) {
        // Column already exists, ignore error
        if (error.message?.includes('duplicate column name')) {
          console.log('⚠️ Column is_paid already exists in splits table');
        } else {
          console.error('❌ Error adding is_paid column:', error);
        }
      }

      // Migration: Add participant_type column to participants table if it doesn't exist
      try {
        await this.db.execAsync('ALTER TABLE participants ADD COLUMN participant_type TEXT DEFAULT "temporary"');
        console.log('✅ Migration: Added participant_type column to participants table');
      } catch (error: any) {
        // Column already exists, ignore error
        if (error.message?.includes('duplicate column name')) {
          console.log('⚠️ Column participant_type already exists in participants table');
        } else {
          console.error('❌ Error adding participant_type column:', error);
        }
      }

      // Migration: Add receipt_image column to expenses table if it doesn't exist
      try {
        await this.db.execAsync('ALTER TABLE expenses ADD COLUMN receipt_image TEXT');
        console.log('✅ Migration: Added receipt_image column to expenses table');
      } catch (error: any) {
        // Column already exists, ignore error
        if (error.message?.includes('duplicate column name')) {
          console.log('⚠️ Column receipt_image already exists in expenses table');
        } else {
          console.error('❌ Error adding receipt_image column:', error);
        }
      }

      // Migration obsoleta removida - payments table ya no existe, ahora se usa transactions

      // Migration: Add skip_password column to users table if it doesn't exist
      try {
        await this.db.execAsync('ALTER TABLE users ADD COLUMN skip_password INTEGER DEFAULT 0');
        console.log('✅ Migration: Added skip_password column to users table');
      } catch (error: any) {
        // Column already exists, ignore error
        if (error.message?.includes('duplicate column name')) {
          console.log('⚠️ Column skip_password already exists in users table');
        } else {
          console.error('❌ Error adding skip_password column:', error);
        }
      }

      // Migration: Add avatar column to users table if it doesn't exist
      try {
        await this.db.execAsync('ALTER TABLE users ADD COLUMN avatar TEXT');
        console.log('✅ Migration: Added avatar column to users table');
      } catch (error: any) {
        // Column already exists, ignore error
        if (error.message?.includes('duplicate column name')) {
          console.log('⚠️ Column avatar already exists in users table');
        } else {
          console.error('❌ Error adding avatar column:', error);
        }
      }

      // Migration: Add auto_logout column to users table if it doesn't exist
      try {
        await this.db.execAsync('ALTER TABLE users ADD COLUMN auto_logout TEXT DEFAULT "never"');
        console.log('✅ Migration: Added auto_logout column to users table');
      } catch (error: any) {
        // Column already exists, ignore error
        if (error.message?.includes('duplicate column name')) {
          console.log('⚠️ Column auto_logout already exists in users table');
        } else {
          console.error('❌ Error adding auto_logout column:', error);
        }
      }

      // Migration: Add privacy_share_event column to users table if it doesn't exist
      try {
        await this.db.execAsync('ALTER TABLE users ADD COLUMN privacy_share_event INTEGER DEFAULT 1');
        console.log('✅ Migration: Added privacy_share_event column to users table');
      } catch (error: any) {
        // Column already exists, ignore error
        if (error.message?.includes('duplicate column name')) {
          console.log('⚠️ Column privacy_share_event already exists in users table');
        } else {
          console.error('❌ Error adding privacy_share_event column:', error);
        }
      }

      // Migration: Add auto_login column to users table if it doesn't exist
      try {
        await this.db.execAsync('ALTER TABLE users ADD COLUMN auto_login INTEGER DEFAULT 0');
        console.log('✅ Migration: Added auto_login column to users table');
      } catch (error: any) {
        // Column already exists, ignore error
        if (error.message?.includes('duplicate column name')) {
          console.log('⚠️ Column auto_login already exists in users table');
        } else {
          console.error('❌ Error adding auto_login column:', error);
        }
      }

      // Migration: Add last_login column to users table if it doesn't exist
      try {
        await this.db.execAsync('ALTER TABLE users ADD COLUMN last_login TEXT');
        console.log('✅ Migration: Added last_login column to users table');
      } catch (error: any) {
        // Column already exists, ignore error
        if (error.message?.includes('duplicate column name')) {
          console.log('⚠️ Column last_login already exists in users table');
        } else {
          console.error('❌ Error adding last_login column:', error);
        }
      }

      // Migration: Add closed_at column to events table if it doesn't exist
      try {
        const eventsInfo = await this.db.getAllAsync('PRAGMA table_info(events)');
        const hasClosedAt = eventsInfo.some((col: any) => col.name === 'closed_at');
        
        if (!hasClosedAt) {
          await this.db.execAsync('ALTER TABLE events ADD COLUMN closed_at TEXT');
          console.log('✅ Migration: Added closed_at column to events table');
        } else {
          console.log('⚠️ Column closed_at already exists in events table');
        }
      } catch (error: any) {
        console.error('❌ Error in closed_at migration for events:', error);
      }

      // Migration: Add completed_at column to events table if it doesn't exist
      try {
        const eventsInfo = await this.db.getAllAsync('PRAGMA table_info(events)');
        const hasCompletedAt = eventsInfo.some((col: any) => col.name === 'completed_at');
        
        if (!hasCompletedAt) {
          await this.db.execAsync('ALTER TABLE events ADD COLUMN completed_at TEXT');
          console.log('✅ Migration: Added completed_at column to events table');
        } else {
          console.log('⚠️ Column completed_at already exists in events table');
        }
      } catch (error: any) {
        console.error('❌ Error in completed_at migration for events:', error);
      }

      // Migration: Update status CHECK constraint to include 'closed'
      // SQLite doesn't support ALTER to modify CHECK constraints, so we need to recreate the table
      try {
        // Check if events table exists and get its schema
        const tableInfo = await this.db.getAllAsync(`SELECT sql FROM sqlite_master WHERE type='table' AND name='events'`);
        
        if (tableInfo.length > 0) {
          const tableSchema = (tableInfo[0] as any).sql as string;
          
          // Check if the constraint includes 'closed'
          if (tableSchema && !tableSchema.includes("'closed'")) {
            console.log('🔄 Migrating events table to support "closed" status...');
            
            // Get all existing events data
            const existingEvents = await this.db.getAllAsync('SELECT * FROM events');
            
            // Rename old table
            await this.db.execAsync('ALTER TABLE events RENAME TO events_old');
            
            // Create new table with updated constraint
            await this.db.execAsync(`
              CREATE TABLE events (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                description TEXT,
                start_date TEXT NOT NULL,
                location TEXT,
                currency TEXT NOT NULL DEFAULT 'ARS',
                total_amount REAL DEFAULT 0,
                status TEXT CHECK(status IN ('active', 'closed', 'completed', 'archived')) DEFAULT 'active',
                type TEXT CHECK(type IN ('public', 'private')) DEFAULT 'public',
                category TEXT DEFAULT 'evento',
                creator_id TEXT,
                closed_at TEXT,
                completed_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
              )
            `);
            
            // Copy data from old table to new table
            if (existingEvents.length > 0) {
              for (const event of existingEvents) {
                const evt = event as any;
                await this.db.runAsync(
                  `INSERT INTO events (id, name, description, start_date, location, currency, total_amount, status, type, category, creator_id, closed_at, completed_at, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                  [
                    evt.id, evt.name, evt.description, evt.start_date, evt.location,
                    evt.currency, evt.total_amount, evt.status, evt.type, evt.category,
                    evt.creator_id, evt.closed_at, evt.completed_at, evt.created_at, evt.updated_at
                  ]
                );
              }
            }
            
            // Drop old table
            await this.db.execAsync('DROP TABLE events_old');
            
            console.log('✅ Migration: Events table updated to support "closed" status');
          } else {
            console.log('⚠️ Events table already supports "closed" status');
          }
        }
      } catch (error: any) {
        console.error('❌ Error migrating events table status constraint:', error);
      }

      // Migration: Add event_status column to settlements table
      try {
        // Check if event_status column exists
        const settlementsColumns = await this.db.getAllAsync(`PRAGMA table_info(settlements)`);
        const hasEventStatus = settlementsColumns.some((col: any) => col.name === 'event_status');
        
        if (!hasEventStatus) {
          await this.db.execAsync('ALTER TABLE settlements ADD COLUMN event_status TEXT NOT NULL DEFAULT "active"');
          console.log('✅ Migration: Added event_status column to settlements table');
        } else {
          console.log('⚠️ Column event_status already exists in settlements table');
        }
      } catch (error: any) {
        console.error('❌ Error in event_status migration for settlements:', error);
      }

      // Migration: Create expense_payers table if it doesn't exist
      try {
        await this.db.execAsync(`
          CREATE TABLE IF NOT EXISTS expense_payers (
            id TEXT PRIMARY KEY,
            expense_id TEXT NOT NULL,
            participant_id TEXT NOT NULL,
            amount REAL NOT NULL,
            created_at TEXT,
            updated_at TEXT,
            FOREIGN KEY (expense_id) REFERENCES expenses (id) ON DELETE CASCADE,
            FOREIGN KEY (participant_id) REFERENCES participants (id) ON DELETE CASCADE
          )
        `);
        console.log('✅ Migration: expense_payers table ensured');
      } catch (error: any) {
        console.error('❌ Error creating expense_payers table:', error);
      }

      // Migration: Initialize app versions data
      try {
        await this.initializeVersionHistory();
        console.log('✅ Migration: Version history initialized');
      } catch (error: any) {
        console.error('❌ Error initializing version history:', error);
      }

      // Migration: Add parent_participant_id column to event_participants table
      try {
        await this.db.execAsync('ALTER TABLE event_participants ADD COLUMN parent_participant_id TEXT');
        console.log('✅ Migration: Added parent_participant_id column to event_participants table');
      } catch (error: any) {
        if (error.message?.includes('duplicate column name')) {
          console.log('⚠️ Column parent_participant_id already exists in event_participants table');
        } else {
          console.error('❌ Error adding parent_participant_id column:', error);
        }
      }

      // Migration: Add is_locked column to events table and migrate completed → active+locked
      try {
        const eventsInfo = await this.db.getAllAsync(`PRAGMA table_info(events)`);
        const hasIsLocked = eventsInfo.some((col: any) => col.name === 'is_locked');
        if (!hasIsLocked) {
          await this.db.execAsync('ALTER TABLE events ADD COLUMN is_locked INTEGER NOT NULL DEFAULT 0');
          await this.db.execAsync(`UPDATE events SET status = 'active', is_locked = 1 WHERE status = 'completed'`);
          console.log('✅ Migration: Added is_locked column, migrated completed → active+locked');
        } else {
          console.log('⚠️ Column is_locked already exists in events table');
        }
      } catch (error: any) {
        console.error('❌ Error in is_locked migration:', error);
      }

      // Migration: Add is_express column to events table
      try {
        const eventsInfo2 = await this.db.getAllAsync(`PRAGMA table_info(events)`);
        const hasIsExpress = eventsInfo2.some((col: any) => col.name === 'is_express');
        if (!hasIsExpress) {
          await this.db.execAsync('ALTER TABLE events ADD COLUMN is_express INTEGER NOT NULL DEFAULT 0');
          console.log('✅ Migration: Added is_express column to events table');
        } else {
          console.log('⚠️ Column is_express already exists in events table');
        }
      } catch (error: any) {
        console.error('❌ Error in is_express migration:', error);
      }

      // Migration: Add participants linking fields (user_id, created_by_user_id, is_public, times_used, last_used_at)
      try {
        const participantsInfo = await this.db.getAllAsync(`PRAGMA table_info(participants)`);
        const colNames = participantsInfo.map((c: any) => c.name);
        if (!colNames.includes('user_id')) {
          await this.db.execAsync('ALTER TABLE participants ADD COLUMN user_id TEXT REFERENCES users(id)');
          console.log('✅ Migration: Added user_id column to participants table');
        }
        if (!colNames.includes('created_by_user_id')) {
          await this.db.execAsync('ALTER TABLE participants ADD COLUMN created_by_user_id TEXT REFERENCES users(id)');
          console.log('✅ Migration: Added created_by_user_id column to participants table');
        }
        if (!colNames.includes('is_public')) {
          await this.db.execAsync('ALTER TABLE participants ADD COLUMN is_public INTEGER DEFAULT 0');
          console.log('✅ Migration: Added is_public column to participants table');
        }
        // Ensure legacy friends (no created_by_user_id) have is_public = 0
        await this.db.execAsync(`UPDATE participants SET is_public = 0 WHERE is_public IS NULL`);
        console.log('✅ Migration: Ensured legacy friends have is_public = 0');
        if (!colNames.includes('times_used')) {
          await this.db.execAsync('ALTER TABLE participants ADD COLUMN times_used INTEGER DEFAULT 0');
          console.log('✅ Migration: Added times_used column to participants table');
        }
        if (!colNames.includes('nickname')) {
          await this.db.execAsync('ALTER TABLE participants ADD COLUMN nickname TEXT');
          console.log('✅ Migration: Added nickname column to participants table');
        }
        if (!colNames.includes('last_used_at')) {
          await this.db.execAsync('ALTER TABLE participants ADD COLUMN last_used_at TEXT');
          console.log('✅ Migration: Added last_used_at column to participants table');
        }
      } catch (error: any) {
        console.error('❌ Error in participants linking migration:', error);
      }

      // Migration: Add chat_mode_advanced column to users table
      try {
        const usersInfo = await this.db.getAllAsync(`PRAGMA table_info(users)`);
        const hasChatMode = usersInfo.some((col: any) => col.name === 'chat_mode_advanced');
        if (!hasChatMode) {
          await this.db.execAsync('ALTER TABLE users ADD COLUMN chat_mode_advanced INTEGER DEFAULT 0');
          console.log('✅ Migration: Added chat_mode_advanced column to users table');
        } else {
          console.log('⚠️ Column chat_mode_advanced already exists in users table');
        }
      } catch (error: any) {
        console.error('❌ Error in chat_mode_advanced migration:', error);
      }

      // Migration: Add biometric_enabled column to users table
      try {
        const usersInfo2 = await this.db.getAllAsync(`PRAGMA table_info(users)`);
        const hasBiometric = usersInfo2.some((col: any) => col.name === 'biometric_enabled');
        if (!hasBiometric) {
          await this.db.execAsync('ALTER TABLE users ADD COLUMN biometric_enabled INTEGER DEFAULT 0');
          console.log('✅ Migration: Added biometric_enabled column to users table');
        }
      } catch (error: any) {
        console.error('❌ Error in biometric_enabled migration:', error);
      }

      // Migration: Create user_preferences table if it doesn't exist
      try {
        await this.db.execAsync(`
          CREATE TABLE IF NOT EXISTS user_preferences (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(id),
            key TEXT NOT NULL,
            value TEXT NOT NULL,
            updated_at TEXT,
            UNIQUE(user_id, key)
          )
        `);
        console.log('✅ Migration: user_preferences table ensured');
      } catch (error: any) {
        console.error('❌ Error creating user_preferences table:', error);
      }

      // Migration: Add original_amount column to expenses table (multi-currency support)
      try {
        await this.db.execAsync('ALTER TABLE expenses ADD COLUMN original_amount REAL DEFAULT NULL');
        console.log('✅ Migration: Added original_amount column to expenses table');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) {
          console.error('❌ Error adding original_amount column to expenses:', error);
        }
      }

      // Migration: Add conversion_rate column to expenses table (multi-currency support)
      try {
        await this.db.execAsync('ALTER TABLE expenses ADD COLUMN conversion_rate REAL DEFAULT 1.0');
        console.log('✅ Migration: Added conversion_rate column to expenses table');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) {
          console.error('❌ Error adding conversion_rate column to expenses:', error);
        }
      }

      // Migration: Add closing_comment column to events table
      try {
        await this.db.execAsync('ALTER TABLE events ADD COLUMN closing_comment TEXT');
        console.log('✅ Migration: Added closing_comment column to events table');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) {
          console.error('❌ Error adding closing_comment column to events:', error);
        }
      }

      // Migration: Add sync_status column to main tables (preparación para Supabase)
      const syncTables = ['events', 'participants', 'expenses', 'splits', 'settlements', 'users'];
      for (const table of syncTables) {
        try {
          await this.db.execAsync(
            `ALTER TABLE ${table} ADD COLUMN sync_status TEXT NOT NULL DEFAULT 'pending'`
          );
          console.log(`✅ Migration: Added sync_status column to ${table}`);
        } catch (error: any) {
          if (!error.message?.includes('duplicate column name')) {
            console.error(`❌ Error adding sync_status to ${table}:`, error);
          }
        }
      }

      // Migration: sync_status en event_participants. Sin esta marca, el pull no puede
      // distinguir una membresía recién creada (aún sin subir) de una borrada en la nube.
      try {
        await this.db.execAsync(
          `ALTER TABLE event_participants ADD COLUMN sync_status TEXT NOT NULL DEFAULT 'pending'`
        );
        // En eventos compartidos de solo lectura no se crean membresías locales: todas
        // vinieron de la nube (si quedaran 'pending' nunca se reflejaría su borrado).
        await this.db.execAsync(
          `UPDATE event_participants SET sync_status = 'synced'
           WHERE event_id IN (SELECT id FROM events WHERE is_shared = 1 AND shared_role = 'viewer')`
        );
        console.log('✅ Migration: Added sync_status column to event_participants');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) {
          console.error('❌ Error adding sync_status to event_participants:', error);
        }
      }

      // Migration: Add description column to activities table (Organización)
      try {
        await this.db.execAsync('ALTER TABLE activities ADD COLUMN description TEXT');
        console.log('✅ Migration: Added description column to activities table');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name') && !error.message?.includes('no such table')) {
          console.error('❌ Error adding description to activities:', error);
        }
      }

      // Migration: ícono elegido para una actividad
      try {
        await this.db.execAsync('ALTER TABLE activities ADD COLUMN icon TEXT');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name') && !error.message?.includes('no such table')) {
          console.error('❌ Error adding icon to activities:', error);
        }
      }

      // Migration: Add supabase_user_id to users table (vinculación con Supabase Auth)
      try {
        await this.db.execAsync('ALTER TABLE users ADD COLUMN supabase_user_id TEXT');
        console.log('✅ Migration: Added supabase_user_id column to users table');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) {
          console.error('❌ Error adding supabase_user_id column:', error);
        }
      }

      // Migration: Add is_shared + shared_role columns to events table
      try {
        await this.db.execAsync('ALTER TABLE events ADD COLUMN is_shared INTEGER NOT NULL DEFAULT 0');
        console.log('✅ Migration: Added is_shared column to events table');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) {
          console.error('❌ Error adding is_shared column to events:', error);
        }
      }
      try {
        await this.db.execAsync('ALTER TABLE events ADD COLUMN shared_role TEXT');
        console.log('✅ Migration: Added shared_role column to events table');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) {
          console.error('❌ Error adding shared_role column to events:', error);
        }
      }

      // Migration: Create event_shares table (tracks shared events sent/received)
      try {
        await this.db.execAsync(`
          CREATE TABLE IF NOT EXISTS event_shares (
            id TEXT PRIMARY KEY,
            event_id TEXT NOT NULL,
            direction TEXT NOT NULL CHECK(direction IN ('sent', 'received')),
            role TEXT NOT NULL CHECK(role IN ('editor', 'viewer')),
            owner_name TEXT,
            synced_at TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE
          )
        `);
        console.log('✅ Migration: event_shares table ensured');
      } catch (error: any) {
        console.error('❌ Error creating event_shares table:', error);
      }

      // Migration: Add payer_name column to expenses table (desnormalizado para historial)
      try {
        await this.db.execAsync("ALTER TABLE expenses ADD COLUMN payer_name TEXT NOT NULL DEFAULT ''");
        console.log('✅ Migration: Added payer_name column to expenses table');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) {
          console.error('❌ Error adding payer_name column to expenses:', error);
        }
      }

      // Migration: Add share_id column to events table
      try {
        await this.db.execAsync('ALTER TABLE events ADD COLUMN share_id TEXT');
        console.log('✅ Migration: Added share_id column to events table');
      } catch (error: any) {
        if (!error.message?.includes('duplicate column name')) {
          console.error('❌ Error adding share_id column to events:', error);
        }
      }

    } catch (error) {
      console.error('❌ Error running migrations:', error);
    }
  }

  private async dropAndRecreateDatabase() {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Drop all existing tables including problematic legacy ones
      await this.db.execAsync('DROP TABLE IF EXISTS transactions');
      await this.db.execAsync('DROP TABLE IF EXISTS splits');
      await this.db.execAsync('DROP TABLE IF EXISTS expenses');
      await this.db.execAsync('DROP TABLE IF EXISTS event_participants');
      await this.db.execAsync('DROP TABLE IF EXISTS participants');
      await this.db.execAsync('DROP TABLE IF EXISTS events');
      await this.db.execAsync('DROP TABLE IF EXISTS users');
      await this.db.execAsync('DROP TABLE IF EXISTS app_versions');
      // Drop problematic legacy tables
      await this.db.execAsync('DROP TABLE IF EXISTS settlements_legacy');
      await this.db.execAsync('DROP TABLE IF EXISTS payments_legacy');
      await this.db.execAsync('DROP TABLE IF EXISTS document_views');
      await this.db.execAsync('DROP TABLE IF EXISTS expense_splits');
      await this.db.execAsync('DROP TABLE IF EXISTS participant_inclusion_rules');
      
      console.log('🗑️ Dropped existing tables');
      await this.createTables();
    } catch (error) {
      console.error('❌ Error dropping and recreating database:', error);
      throw error;
    }
  }

  // ===== VERSION MANAGEMENT METHODS =====
  private async initializeVersionHistory() {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Check if versions already exist
      const existingVersions = await this.db.getAllAsync('SELECT COUNT(*) as count FROM app_versions');
      const versionCount = (existingVersions[0] as any)?.count || 0;

      if (versionCount === 0) {
        console.log('🔄 Initializing version history...');
        
        // Insert version 1.0.0 - Foundation
        await this.db.runAsync(`
          INSERT INTO app_versions (
            version, version_name, release_date, is_current, 
            changelog_improvements, changelog_features, changelog_bugfixes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          '1.0.0',
          'Lanzamiento Inicial',
          '1 Oct 2025',
          0, // Not current version
          JSON.stringify([]),
          JSON.stringify([
            'Gestión de gastos compartidos',
            'Creación y administración de eventos',
            'Cálculos automáticos de liquidaciones',
            'Sistema de usuarios y perfiles básico'
          ]),
          JSON.stringify([]),
          '2025-10-01T00:00:00.000Z'
        ]);

        // Insert consolidated version 1.1.0 with all evolved features
        await this.db.runAsync(`
          INSERT INTO app_versions (
            version, version_name, release_date, is_current, 
            changelog_improvements, changelog_features, changelog_bugfixes, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          '1.1.0',
          'Versión Consolidada',
          '11 Dic 2025',
          1, // Is current version
          JSON.stringify([
            'Perfil de usuario completamente renovado',
            'Validaciones mejoradas en formularios',
            'Botones de edición más intuitivos',
            'Avatar editable directamente',
            'Interfaz de liquidaciones mejorada',
            'Cálculos de gastos optimizados',
            'Rendimiento general mejorado',
            'Interfaz de usuario refinada'
          ]),
          JSON.stringify([
            'Gestión avanzada de eventos y participantes',
            'Sistema completo de exportación/importación',
            'Notificaciones WhatsApp integradas',
            'Temas claro/oscuro',
            'Soporte para múltiples monedas',
            'Auto-logout configurable',
            'Sistema de privacidad y notificaciones',
            'Gestión completa de liquidaciones',
            'Avatar editable con cámara/galería',
            'Modal de historial de versiones'
          ]),
          JSON.stringify([
            'Alineación de botones en modo edición',
            'Visibilidad mejorada en modo oscuro',
            'Errores de validación de campos',
            'Problemas de base de datos corregidos',
            'Migraciones de esquema implementadas',
            'Duplicaciones de liquidaciones solucionadas',
            'Persistencia de notificaciones corregida',
            'Iconos alineados correctamente',
            'Estabilidad general mejorada'
          ]),
          new Date().toISOString()
        ]);

        console.log('✅ Version history initialized with consolidated v1.1.0');
      } else {
        console.log('⚠️ Version history already exists');
      }
    } catch (error) {
      console.error('❌ Error initializing version history:', error);
      throw error;
    }
  }

  async getCurrentVersion(): Promise<{ version: string; versionName: string } | null> {
    if (!this.db) throw new Error('Database not initialized');
    
    try {
      const result = await this.db.getFirstAsync(
        'SELECT version, version_name FROM app_versions WHERE is_current = 1 ORDER BY created_at DESC LIMIT 1'
      ) as any;
      
      return result ? { 
        version: result.version, 
        versionName: result.version_name || result.version 
      } : null;
    } catch (error) {
      console.error('❌ Error getting current version:', error);
      return null;
    }
  }

  async getVersionHistory(): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');
    
    try {
      const versions = await this.db.getAllAsync(`
        SELECT * FROM app_versions 
        ORDER BY created_at DESC
      `);
      
      return versions.map((v: any) => ({
        ...v,
        changelog_improvements: v.changelog_improvements ? JSON.parse(v.changelog_improvements) : [],
        changelog_features: v.changelog_features ? JSON.parse(v.changelog_features) : [],
        changelog_bugfixes: v.changelog_bugfixes ? JSON.parse(v.changelog_bugfixes) : []
      }));
    } catch (error) {
      console.error('❌ Error getting version history:', error);
      return [];
    }
  }

  private async createTables() {
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log('✅ Creating tables if they don\'t exist...');

      // Events table
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS events (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          description TEXT,
          start_date TEXT NOT NULL,
          location TEXT,
          currency TEXT NOT NULL DEFAULT 'ARS',
          total_amount REAL DEFAULT 0,
          status TEXT CHECK(status IN ('active', 'closed', 'completed', 'archived')) DEFAULT 'active',
          type TEXT CHECK(type IN ('public', 'private')) DEFAULT 'public',
          category TEXT DEFAULT 'evento',
          creator_id TEXT,
          closed_at TEXT,
          completed_at TEXT,
          is_locked INTEGER NOT NULL DEFAULT 0,
          is_express INTEGER NOT NULL DEFAULT 0,
          is_shared INTEGER NOT NULL DEFAULT 0,
          shared_role TEXT,
          share_id TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        )
      `);

      // Participants table
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS participants (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          nickname TEXT,
          email TEXT,
          phone TEXT,
          alias_cbu TEXT,
          avatar TEXT,
          is_active INTEGER DEFAULT 1,
          participant_type TEXT CHECK(participant_type IN ('friend', 'temporary')) DEFAULT 'temporary',
          user_id TEXT REFERENCES users(id),
          created_by_user_id TEXT REFERENCES users(id),
          is_public INTEGER DEFAULT 0,
          times_used INTEGER DEFAULT 0,
          last_used_at TEXT,
          created_at TEXT,
          updated_at TEXT
        )
      `);

      // Event Participants relationship table
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS event_participants (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          participant_id TEXT NOT NULL,
          role TEXT CHECK(role IN ('owner', 'admin', 'member', 'viewer')) DEFAULT 'member',
          balance REAL DEFAULT 0,
          joined_at TEXT,
          parent_participant_id TEXT,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
          FOREIGN KEY (participant_id) REFERENCES participants (id) ON DELETE CASCADE,
          UNIQUE(event_id, participant_id)
        )
      `);

      // Expenses table
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS expenses (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          description TEXT NOT NULL,
          amount REAL NOT NULL,
          currency TEXT NOT NULL DEFAULT 'USD',
          date TEXT NOT NULL,
          category TEXT,
          payer_id TEXT NOT NULL,
          payer_name TEXT NOT NULL DEFAULT '',
          receipt_image TEXT,
          is_active INTEGER DEFAULT 1,
          created_at TEXT,
          updated_at TEXT,
          FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
          FOREIGN KEY (payer_id) REFERENCES participants (id)
        )
      `);

      // Splits table
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS splits (
          id TEXT PRIMARY KEY,
          expense_id TEXT NOT NULL,
          participant_id TEXT NOT NULL,
          amount REAL NOT NULL,
          percentage REAL,
          type TEXT CHECK(type IN ('equal', 'fixed', 'percentage', 'custom')) DEFAULT 'equal',
          is_paid INTEGER DEFAULT 0,
          created_at TEXT,
          updated_at TEXT,
          FOREIGN KEY (expense_id) REFERENCES expenses (id) ON DELETE CASCADE,
          FOREIGN KEY (participant_id) REFERENCES participants (id) ON DELETE CASCADE
        )
      `);

      // Expense payers table (multi-payer support)
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS expense_payers (
          id TEXT PRIMARY KEY,
          expense_id TEXT NOT NULL,
          participant_id TEXT NOT NULL,
          amount REAL NOT NULL,
          created_at TEXT,
          updated_at TEXT,
          FOREIGN KEY (expense_id) REFERENCES expenses (id) ON DELETE CASCADE,
          FOREIGN KEY (participant_id) REFERENCES participants (id) ON DELETE CASCADE
        )
      `);

      // Settlements table unificada (liquidaciones con pagos)
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS settlements (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          from_participant_id TEXT NOT NULL,
          from_participant_name TEXT NOT NULL,
          to_participant_id TEXT NOT NULL,
          to_participant_name TEXT NOT NULL,
          amount REAL NOT NULL,
          
          -- ESTADO DE PAGO SIMPLE
          is_paid INTEGER DEFAULT 0,
          paid_at TEXT,
          
          -- ESTADO DEL EVENTO CUANDO SE CREA/ACTUALIZA LA LIQUIDACIÓN
          event_status TEXT NOT NULL DEFAULT 'active',
          
          -- METADATOS DEL PAGO
          receipt_image TEXT,
          notes TEXT,
          
          -- AUDITORIA
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          
          -- RELACIONES
          FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
          FOREIGN KEY (from_participant_id) REFERENCES participants (id),
          FOREIGN KEY (to_participant_id) REFERENCES participants (id)
        )
      `);

      // Migrar datos existentes de transactions a settlements
      await this.migrateTransactionsToSettlements();

      // Users table for profile data
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          username TEXT UNIQUE NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password TEXT NOT NULL,
          name TEXT NOT NULL,
          phone TEXT,
          alias_cbu TEXT,
          avatar TEXT,
          preferred_currency TEXT DEFAULT 'ARS',
          auto_logout TEXT DEFAULT 'never',
          skip_password INTEGER DEFAULT 0,
          auto_login INTEGER DEFAULT 0,
          chat_mode_advanced INTEGER DEFAULT 0,
          notifications_expense_added INTEGER DEFAULT 1,
          notifications_payment_received INTEGER DEFAULT 0,
          notifications_event_updated INTEGER DEFAULT 0,
          notifications_weekly_report INTEGER DEFAULT 0,
          privacy_share_email INTEGER DEFAULT 0,
          privacy_share_phone INTEGER DEFAULT 0,
          privacy_allow_invitations INTEGER DEFAULT 1,
          privacy_share_event INTEGER DEFAULT 1,
          last_login TEXT,
          biometric_enabled INTEGER DEFAULT 0,
          created_at TEXT,
          updated_at TEXT
        )
      `);

      // User preferences table (key-value for dynamic preferences)
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS user_preferences (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id),
          key TEXT NOT NULL,
          value TEXT NOT NULL,
          updated_at TEXT,
          UNIQUE(user_id, key)
        )
      `);

      // Create indexes for better performance
      // App Versions table for version history management
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS app_versions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          version TEXT UNIQUE NOT NULL,
          version_name TEXT,
          release_date TEXT NOT NULL,
          is_current INTEGER DEFAULT 0,
          changelog_improvements TEXT,
          changelog_features TEXT,
          changelog_bugfixes TEXT,
          created_at TEXT NOT NULL
        )
      `);

      // Consolidation assignments table
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS consolidation_assignments (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          event_id TEXT NOT NULL,
          payer_id TEXT NOT NULL,
          payer_name TEXT NOT NULL,
          debtor_id TEXT NOT NULL,
          debtor_name TEXT NOT NULL,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          
          FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE,
          FOREIGN KEY (payer_id) REFERENCES participants (id),
          FOREIGN KEY (debtor_id) REFERENCES participants (id)
        )
      `);

      // Event shares table: registro local de eventos compartidos/recibidos via QR
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS event_shares (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          direction TEXT NOT NULL CHECK(direction IN ('sent', 'received')),
          role TEXT NOT NULL CHECK(role IN ('editor', 'viewer')),
          owner_name TEXT,
          synced_at TEXT,
          created_at TEXT NOT NULL,
          FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE
        )
      `);

      // Activities table: tareas de organización dentro de un evento
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS activities (
          id TEXT PRIMARY KEY,
          event_id TEXT NOT NULL,
          title TEXT NOT NULL,
          description TEXT,
          icon TEXT,
          position INTEGER DEFAULT 0,
          created_by_user_id TEXT,
          created_at TEXT,
          updated_at TEXT,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE CASCADE
        )
      `);

      // Activity participants relationship table (join actividad ↔ participante)
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS activity_participants (
          id TEXT PRIMARY KEY,
          activity_id TEXT NOT NULL,
          participant_id TEXT NOT NULL,
          created_at TEXT,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          FOREIGN KEY (activity_id) REFERENCES activities (id) ON DELETE CASCADE,
          FOREIGN KEY (participant_id) REFERENCES participants (id) ON DELETE CASCADE,
          UNIQUE(activity_id, participant_id)
        )
      `);

      // Activity templates table: plantillas reutilizables del usuario
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS activity_templates (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          name TEXT NOT NULL,
          tasks TEXT NOT NULL DEFAULT '[]',
          created_at TEXT,
          updated_at TEXT
        )
      `);

      // Deletions (tombstones): registros eliminados localmente pendientes de
      // propagar a Supabase. Sin esto, el push (solo upsert) nunca borra en la
      // nube y el pull vuelve a traer el registro eliminado.
      await this.db.execAsync(`
        CREATE TABLE IF NOT EXISTS deletions (
          id TEXT PRIMARY KEY,
          table_name TEXT NOT NULL,
          record_id TEXT NOT NULL,
          deleted_at TEXT NOT NULL,
          UNIQUE(table_name, record_id)
        )
      `);

      await this.db.execAsync(`CREATE INDEX IF NOT EXISTS idx_event_participants_event_id ON event_participants(event_id)`);
      await this.db.execAsync(`CREATE INDEX IF NOT EXISTS idx_expenses_event_id ON expenses(event_id)`);
      await this.db.execAsync(`CREATE INDEX IF NOT EXISTS idx_splits_expense_id ON splits(expense_id)`);
      await this.db.execAsync(`CREATE INDEX IF NOT EXISTS idx_settlements_event_id ON settlements(event_id)`);
      await this.db.execAsync(`CREATE INDEX IF NOT EXISTS idx_consolidation_assignments_event_id ON consolidation_assignments(event_id)`);
      await this.db.execAsync(`CREATE INDEX IF NOT EXISTS idx_app_versions_current ON app_versions(is_current)`);
      await this.db.execAsync(`CREATE INDEX IF NOT EXISTS idx_activities_event_id ON activities(event_id)`);
      await this.db.execAsync(`CREATE INDEX IF NOT EXISTS idx_activity_participants_activity_id ON activity_participants(activity_id)`);
      await this.db.execAsync(`CREATE INDEX IF NOT EXISTS idx_activity_participants_participant_id ON activity_participants(participant_id)`);
      await this.db.execAsync(`CREATE INDEX IF NOT EXISTS idx_activity_templates_user_id ON activity_templates(user_id)`);

      console.log('✅ All tables and indexes created successfully');
      
      // Crear el usuario demo si no existe
      await this.createDemoUserIfNotExists();
      
      console.log('✅ Database tables ready and demo user verified');
    } catch (error) {
      console.error('❌ Error creating tables:', error);
      throw error;
    }
  }

  private async createDemoUserIfNotExists(): Promise<void> {
    try {
      const demoUser = await this.getUserByCredential('demo');
      if (!demoUser) {
        console.log('📝 Creating demo user...');
        await this.createUser({
          id: 'demo-user',
          name: 'Usuario Demo',
          username: 'demo',
          email: 'demo@splitsmart.com',
          password: '',
          skipPassword: true
        });
        console.log('✅ Demo user created in database with skipPassword');
      } else {
        console.log('✅ Demo user already exists');
      }
    } catch (error) {
      console.error('❌ Error creating demo user:', error);
    }
  }

  // Events CRUD
  async createEvent(event: Omit<Event, 'totalAmount'>): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `INSERT INTO events (id, name, description, start_date, location, currency, status, type, category, creator_id, is_express, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          event.id,
          event.name,
          event.description || null,
          event.startDate,
          event.location || null,
          event.currency,
          event.status,
          event.type,
          event.category || null,
          event.creatorId || null,
          event.isExpress ? 1 : 0,
          event.createdAt,
          event.updatedAt
        ]
      );
    } catch (error) {
      console.error('❌ Error creating event:', error);
      throw error;
    }
  }

  async updateEvent(id: string, updates: Partial<Event>): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Construir la consulta dinámicamente basada en los campos a actualizar
      const fields = [];
      const values = [];
      
      if (updates.name !== undefined) {
        fields.push('name = ?');
        values.push(updates.name);
      }
      if (updates.description !== undefined) {
        fields.push('description = ?');
        values.push(updates.description);
      }
      if (updates.startDate !== undefined) {
        fields.push('start_date = ?');
        values.push(updates.startDate);
      }
      if (updates.location !== undefined) {
        fields.push('location = ?');
        values.push(updates.location);
      }
      if (updates.currency !== undefined) {
        fields.push('currency = ?');
        values.push(updates.currency);
      }
      if (updates.status !== undefined) {
        fields.push('status = ?');
        values.push(updates.status);
      }
      if (updates.type !== undefined) {
        fields.push('type = ?');
        values.push(updates.type);
      }
      if (updates.category !== undefined) {
        fields.push('category = ?');
        values.push(updates.category);
      }
      if (updates.closedAt !== undefined) {
        fields.push('closed_at = ?');
        values.push(updates.closedAt);
      }
      if (updates.completedAt !== undefined) {
        fields.push('completed_at = ?');
        values.push(updates.completedAt);
      }
      if (updates.isLocked !== undefined) {
        fields.push('is_locked = ?');
        values.push(updates.isLocked ? 1 : 0);
      }
      if (updates.closingComment !== undefined) {
        fields.push('closing_comment = ?');
        values.push(updates.closingComment);
      }
      
      // Siempre actualizar updated_at
      fields.push('updated_at = ?');
      values.push(new Date().toISOString());
      // Marcar pendiente para que el push lo suba a Supabase y el pull no lo revierta
      fields.push("sync_status = 'pending'");
      
      // Añadir el ID al final
      values.push(id);
      
      const query = `UPDATE events SET ${fields.join(', ')} WHERE id = ?`;
      
      await this.db.runAsync(query, values);
      
      console.log('✅ Event updated successfully:', id);
    } catch (error) {
      console.error('❌ Error updating event:', error);
      throw error;
    }
  }

  async deleteEvent(id: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      for (const activity of await this.getActivitiesByEvent(id)) await this.deleteActivity(activity.id);

      // Capturar ids de hijos antes de borrar para registrar tombstones
      const settlementRows = await this.db.getAllAsync('SELECT id FROM settlements WHERE event_id = ?', [id]) as Array<{ id: string }>;
      const splitRows = await this.db.getAllAsync('SELECT id FROM splits WHERE expense_id IN (SELECT id FROM expenses WHERE event_id = ?)', [id]) as Array<{ id: string }>;
      const expenseRows = await this.db.getAllAsync('SELECT id FROM expenses WHERE event_id = ?', [id]) as Array<{ id: string }>;
      const epRows = await this.db.getAllAsync('SELECT id FROM event_participants WHERE event_id = ?', [id]) as Array<{ id: string }>;

      // Eliminar en orden por dependencias
      await this.db.runAsync('DELETE FROM settlements WHERE event_id = ?', [id]);
      await this.db.runAsync('DELETE FROM splits WHERE expense_id IN (SELECT id FROM expenses WHERE event_id = ?)', [id]);
      await this.db.runAsync('DELETE FROM expenses WHERE event_id = ?', [id]);
      await this.db.runAsync('DELETE FROM event_participants WHERE event_id = ?', [id]);
      await this.db.runAsync('DELETE FROM events WHERE id = ?', [id]);

      for (const r of splitRows) await this._recordDeletion('splits', r.id);
      for (const r of settlementRows) await this._recordDeletion('settlements', r.id);
      for (const r of expenseRows) await this._recordDeletion('expenses', r.id);
      for (const r of epRows) await this._recordDeletion('event_participants', r.id);
      await this._recordDeletion('events', id);

      console.log('✅ Event and related data deleted successfully:', id);
    } catch (error) {
      console.error('❌ Error deleting event:', error);
      throw error;
    }
  }

  async getEvents(): Promise<Event[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync('SELECT * FROM events ORDER BY created_at DESC');
      return result.map((row: any) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        startDate: row.start_date,
        location: row.location,
        currency: row.currency,
        totalAmount: row.total_amount,
        status: row.status,
        type: row.type,
        category: row.category,
        creatorId: row.creator_id,
        closedAt: row.closed_at,
        completedAt: row.completed_at,
        isLocked: row.is_locked === 1 || row.is_locked === true,
        isExpress: row.is_express === 1 || row.is_express === true,
        isShared: row.is_shared === 1 || row.is_shared === true,
        sharedRole: (row.shared_role as 'editor' | 'viewer') || undefined,
        shareId: row.share_id || undefined,
        closingComment: row.closing_comment || undefined,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));
    } catch (error) {
      console.error('❌ Error getting events:', error);
      throw error;
    }
  }

  async getEventById(eventId: string): Promise<Event | null> {
    if (!this.db || !this.isInitialized) {
      console.error('❌ Database not ready in getEventById. Initialized:', this.isInitialized);
      return null;
    }

    try {
      console.log(`📥 Getting event by ID: ${eventId}`);
      const result = await this.db.getFirstAsync(
        'SELECT * FROM events WHERE id = ?',
        [eventId]
      ) as any;
      
      if (!result) {
        console.log(`❌ Event not found: ${eventId}`);
        return null;
      }

      return {
        id: result.id,
        name: result.name,
        description: result.description,
        startDate: result.start_date,
        location: result.location,
        currency: result.currency,
        totalAmount: result.total_amount,
        status: result.status,
        type: result.type,
        category: result.category,
        creatorId: result.creator_id,
        closedAt: result.closed_at,
        completedAt: result.completed_at,
        isLocked: result.is_locked === 1 || result.is_locked === true,
        isExpress: result.is_express === 1 || result.is_express === true,
        isShared: result.is_shared === 1 || result.is_shared === true,
        sharedRole: (result.shared_role as 'editor' | 'viewer') || undefined,
        shareId: result.share_id || undefined,
        closingComment: result.closing_comment || undefined,
        createdAt: result.created_at,
        updatedAt: result.updated_at
      };
    } catch (error) {
      console.error('❌ Error getting event by ID:', error);
      return null;
    }
  }

  /**
   * Importa un evento compartido recibido via QR o deep link.
   * Crea una copia local del evento con isShared=true y el rol indicado.
   * Los IDs originales se reemplazan por nuevos IDs locales.
   * Si se provee shareId (QR online), lo guarda en event_shares.
   */
  async importSharedEvent(payload: any, role: 'editor' | 'viewer', shareId?: string, ownerName?: string, ownerId?: string, onProgress?: ImportProgressFn): Promise<Event> {
    if (!this.db) throw new Error('Database not initialized');

    const now = new Date().toISOString();

    // COLABORACIÓN EN LA NUBE (share con shareId):
    //   Conservamos los IDs ORIGINALES del dueño (evento, participantes, gastos,
    //   splits) para que la sincronización por-registro converja sobre el mismo
    //   event_id en Supabase. Marcamos los registros importados como 'synced'
    //   (ya existen en la nube bajo el dueño) para no re-subirlos como duplicados.
    //   creator_id = ownerId (el dueño es el creador; el colaborador NO reclama
    //   la propiedad del evento).
    // QR EMBEBIDO LEGACY (sin shareId): comportamiento previo → IDs nuevos,
    //   creator_id NULL (se reclama en el push), sync_status por defecto 'pending'.
    const isCloudShare = !!shareId;
    const importSyncStatus = isCloudShare ? 'synced' : 'pending';
    const newEventId = isCloudShare && payload.e?.id ? payload.e.id : generateId();
    const creatorId = isCloudShare && ownerId ? ownerId : null;

    const db = this.db;
    // Ejecuta una fase informando inicio/ok/error para el popup de diagnóstico.
    const step = async (id: ImportStepId, fn: () => Promise<void>) => {
      onProgress?.(id, 'running');
      try {
        await fn();
        onProgress?.(id, 'ok');
      } catch (e: any) {
        onProgress?.(id, 'error', e?.message || String(e));
        throw e;
      }
    };
    // Todo el import en UNA transacción: si algo falla se revierte completo y no
    // queda un evento "a medias" (que luego rompía los reintentos por UNIQUE y
    // nunca llegaba a registrarse como colaborador en la nube).
    // En shares de la nube se usa INSERT OR IGNORE para que reimportar un evento
    // ya existente (reintento / ya traído por sync) sea idempotente.
    const ins = isCloudShare ? 'INSERT OR IGNORE' : 'INSERT';

    await db.withTransactionAsync(async () => {
      // Crear el evento
      await step('event', async () => {
      await db.runAsync(
        `${ins} INTO events (id, name, description, start_date, location, currency, total_amount, status, type, category, creator_id, is_locked, is_express, is_shared, shared_role, share_id, sync_status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, 'active', 'public', ?, ?, 0, 0, 1, ?, ?, ?, ?, ?)`,
        [newEventId, payload.e.n, payload.e.d || null, payload.e.s, payload.e.l || null,
         payload.e.c, payload.e.cat || 'evento', creatorId, role, shareId || null, importSyncStatus, now, now]
      );
      if (isCloudShare) {
        // Si el evento ya existe y es PROPIO (no compartido), no se toca: evita que el dueño
        // (o el mismo usuario en otro equipo) se degrade a "viewer" de su propio evento.
        const existing: any = await db.getFirstAsync(`SELECT is_shared FROM events WHERE id = ?`, [newEventId]);
        if (existing && !(existing.is_shared === 1 || existing.is_shared === true)) {
          throw new Error('EVENT_ALREADY_OWNED');
        }
        // Reimport de un evento ya compartido: refrescar rol/share.
        await db.runAsync(`UPDATE events SET shared_role = ?, share_id = ? WHERE id = ? AND is_shared = 1`, [role, shareId || null, newEventId]);
      }
      });

      // Mapear IDs originales a IDs locales (identidad si es share de la nube).
      const idMap: Record<string, string> = {};
      // placeholder=true: participante de reemplazo (la referencia no estaba en el snapshot).
      // Queda 'pending' para que se suba a la nube y no deje referencias rotas.
      const ensureParticipant = async (id: string, name: string, placeholder = true) => {
        await db.runAsync(
          `INSERT OR IGNORE INTO participants (id, name, is_active, participant_type, sync_status, created_at, updated_at) VALUES (?, ?, 1, 'temporary', ?, ?, ?)`,
          [id, name || '?', placeholder ? 'pending' : importSyncStatus, now, now]
        );
      };

      await step('participants', async () => {
      // Crear participantes (pasada 1: participants + idMap)
      for (const p of (payload.p || [])) {
        const newParticipantId = isCloudShare && p.id ? p.id : generateId();
        idMap[p.id] = newParticipantId;
        await ensureParticipant(newParticipantId, p.n, false);
      }
      // Vincular al evento (pasada 2: event_participants con parent ya mapeado)
      for (const p of (payload.p || [])) {
        const parentId = p.pp ? (idMap[p.pp] || null) : null;
        await db.runAsync(
          `INSERT OR IGNORE INTO event_participants (id, event_id, participant_id, role, joined_at, parent_participant_id, sync_status) VALUES (?, ?, ?, 'member', ?, ?, ?)`,
          [generateId(), newEventId, idMap[p.id], now, parentId, importSyncStatus]
        );
      }
      });

      await step('expenses', async () => {
      // Crear gastos y splits
      for (const ex of (payload.ex || [])) {
        const newExpenseId = isCloudShare && ex.id ? ex.id : generateId();
        idMap[ex.id] = newExpenseId;
        let newPayerId = idMap[ex.pid];
        if (!newPayerId) {
          // Pagador ausente del snapshot: crear placeholder para no violar la FK payer_id.
          newPayerId = isCloudShare && ex.pid ? ex.pid : generateId();
          idMap[ex.pid] = newPayerId;
          await ensureParticipant(newPayerId, ex.pn);
        }
        await db.runAsync(
          `${ins} INTO expenses (id, event_id, description, amount, currency, date, category, payer_id, payer_name, is_active, sync_status, created_at, updated_at, original_amount, conversion_rate, receipt_image)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
          [newExpenseId, newEventId, ex.d, ex.a, ex.c || payload.e.c,
           ex.dt, ex.cat || null, newPayerId, ex.pn || '', importSyncStatus, now, now,
           ex.oa ?? null, ex.cr ?? 1.0, ex.rc ?? null]
        );
        for (const sp of (payload.sp || []).filter((s: any) => s.eid === ex.id)) {
          const newSplitId = isCloudShare && sp.id ? sp.id : generateId();
          let splitPid = idMap[sp.pid];
          if (!splitPid) {
            splitPid = sp.pid;
            await ensureParticipant(splitPid, '?');
          }
          await db.runAsync(
            `${ins} INTO splits (id, expense_id, participant_id, amount, type, is_paid, sync_status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
            [newSplitId, newExpenseId, splitPid, sp.a, sp.t || 'equal', importSyncStatus, now, now]
          );
        }
      }
      });

      // Pagadores múltiples, liquidaciones y consolidación.
      await step('settlements', async () => {
        for (const epy of (payload.epy || [])) {
          const expId = idMap[epy.eid];
          if (!expId) continue;
          let pid = idMap[epy.pid];
          if (!pid) { pid = epy.pid; await ensureParticipant(pid, '?'); }
          await db.runAsync(
            `INSERT OR IGNORE INTO expense_payers (id, expense_id, participant_id, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`,
            [isCloudShare && epy.id ? epy.id : generateId(), expId, pid, epy.a, now, now]
          );
        }
        for (const st of (payload.st || [])) {
          let fp = idMap[st.fp]; if (!fp) { fp = st.fp; await ensureParticipant(fp, st.fn); }
          let tp = idMap[st.tp]; if (!tp) { tp = st.tp; await ensureParticipant(tp, st.tn); }
          await db.runAsync(
            `${ins} INTO settlements (id, event_id, from_participant_id, from_participant_name, to_participant_id, to_participant_name, amount, is_paid, paid_at, event_status, notes, created_at, updated_at, sync_status, receipt_image)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [isCloudShare && st.id ? st.id : generateId(), newEventId, fp, st.fn || '', tp, st.tn || '', st.a,
             st.ip ? 1 : 0, st.pa || null, st.es || 'active', st.n || null, now, now, importSyncStatus, st.rc ?? null]
          );
        }
        for (const ca of (payload.ca || [])) {
          let pay = idMap[ca.p]; if (!pay) { pay = ca.p; await ensureParticipant(pay, ca.pn); }
          let deb = idMap[ca.d]; if (!deb) { deb = ca.d; await ensureParticipant(deb, ca.dn); }
          const exists = await db.getFirstAsync(
            `SELECT id FROM consolidation_assignments WHERE event_id = ? AND payer_id = ? AND debtor_id = ?`,
            [newEventId, pay, deb]
          );
          if (!exists) {
            await db.runAsync(
              `INSERT INTO consolidation_assignments (event_id, payer_id, payer_name, debtor_id, debtor_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [newEventId, pay, ca.pn || '', deb, ca.dn || '', now, now]
            );
          }
        }
      });

      // Organización (actividades y participantes asignados).
      await step('organization', async () => {
        for (const ac of (payload.ac || [])) {
          const actId = isCloudShare && ac.id ? ac.id : generateId();
          idMap[ac.id] = actId;
          await db.runAsync(
            `INSERT OR IGNORE INTO activities (id, event_id, title, description, icon, position, created_by_user_id, created_at, updated_at, sync_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [actId, newEventId, ac.t, ac.d || null, ac.ic || null, ac.pos ?? 0, ac.cb || null, now, now, importSyncStatus]
          );
        }
        for (const ap of (payload.ap || [])) {
          const actId = idMap[ap.aid];
          if (!actId) continue;
          let pid = idMap[ap.pid];
          if (!pid) { pid = ap.pid; await ensureParticipant(pid, '?'); }
          await db.runAsync(
            `INSERT OR IGNORE INTO activity_participants (id, activity_id, participant_id, created_at, sync_status) VALUES (?, ?, ?, ?, ?)`,
            [isCloudShare && ap.id ? ap.id : generateId(), actId, pid, now, importSyncStatus]
          );
        }
      });
    });

    // Registrar en event_shares si viene de Supabase (tiene shareId)
    if (shareId) {
      try {
        await this.db.runAsync(
          `INSERT OR REPLACE INTO event_shares (id, event_id, direction, role, owner_name, synced_at, created_at)
           VALUES (?, ?, 'received', ?, ?, ?, ?)`,
          [shareId, newEventId, role, ownerName || null, now, now]
        );
      } catch (e) {
        // No bloquear el import si falla el tracking
      }
    }

    const importedEvent = await this.getEventById(newEventId);
    if (!importedEvent) throw new Error('Failed to retrieve imported event');
    return importedEvent;
  }

  /** Verificador de integridad: filas crudas (de un evento, o de todos). */
  async loadIntegrityDataset(eventId?: string): Promise<any> {
    if (!this.db) throw new Error('Database not initialized');
    const db = this.db;
    const all = async (sql: string, params: any[] = []) => {
      try { return (await db.getAllAsync(sql, params)) as any[]; } catch { return []; }
    };
    if (!eventId) {
      const [events, participants, event_participants, expenses, splits, expense_payers, settlements, activities, activity_participants, consolidation_assignments] = await Promise.all([
        all('SELECT * FROM events'), all('SELECT id, name FROM participants'), all('SELECT * FROM event_participants'),
        all('SELECT * FROM expenses'), all('SELECT * FROM splits'), all('SELECT * FROM expense_payers'),
        all('SELECT * FROM settlements'), all('SELECT * FROM activities'), all('SELECT * FROM activity_participants'),
        all('SELECT * FROM consolidation_assignments'),
      ]);
      return { events, participants, event_participants, expenses, splits, expense_payers, settlements, activities, activity_participants, consolidation_assignments };
    }
    const [events, participants, event_participants, expenses, splits, expense_payers, settlements, activities, activity_participants, consolidation_assignments] = await Promise.all([
      all('SELECT * FROM events WHERE id = ?', [eventId]),
      all('SELECT id, name FROM participants'),
      all('SELECT * FROM event_participants WHERE event_id = ?', [eventId]),
      all('SELECT * FROM expenses WHERE event_id = ?', [eventId]),
      all('SELECT s.* FROM splits s JOIN expenses e ON e.id = s.expense_id WHERE e.event_id = ?', [eventId]),
      all('SELECT p.* FROM expense_payers p JOIN expenses e ON e.id = p.expense_id WHERE e.event_id = ?', [eventId]),
      all('SELECT * FROM settlements WHERE event_id = ?', [eventId]),
      all('SELECT * FROM activities WHERE event_id = ?', [eventId]),
      all('SELECT ap.* FROM activity_participants ap JOIN activities a ON a.id = ap.activity_id WHERE a.event_id = ?', [eventId]),
      all('SELECT * FROM consolidation_assignments WHERE event_id = ?', [eventId]),
    ]);
    return { events, participants, event_participants, expenses, splits, expense_payers, settlements, activities, activity_participants, consolidation_assignments };
  }

  /** Aplica reparaciones del verificador en una transacción. */
  async applyIntegrityFixes(fixes: Array<any>): Promise<number> {
    if (!this.db) throw new Error('Database not initialized');
    const db = this.db;
    const allowed = new Set(['events', 'participants', 'event_participants', 'expenses', 'splits', 'expense_payers', 'settlements', 'activities', 'activity_participants', 'consolidation_assignments']);
    let applied = 0;
    const now = new Date().toISOString();
    await db.withTransactionAsync(async () => {
      for (const f of fixes) {
        if (f.op === 'createParticipant') {
          await db.runAsync(
            `INSERT OR IGNORE INTO participants (id, name, is_active, participant_type, sync_status, created_at, updated_at) VALUES (?, ?, 1, 'temporary', 'pending', ?, ?)`,
            [f.id, f.name || '?', now, now]
          );
          applied++;
        } else if (f.op === 'delete' && allowed.has(f.table)) {
          await db.runAsync(`DELETE FROM ${f.table} WHERE id = ?`, [f.key]);
          applied++;
        }
      }
    });
    return applied;
  }

  /** Datos extra del evento para un snapshot COMPLETO. */
  async getEventShareExtras(eventId: string): Promise<any> {
    if (!this.db) throw new Error('Database not initialized');
    const q = async (sql: string) => {
      try { return (await this.db!.getAllAsync(sql, [eventId])) as any[]; } catch { return []; }
    };
    const [expenseExtras, expensePayers, settlements, consolidations, activities, activityParticipants] = await Promise.all([
      q(`SELECT id, original_amount, conversion_rate, receipt_image FROM expenses WHERE event_id = ?`),
      q(`SELECT ep.id, ep.expense_id, ep.participant_id, ep.amount FROM expense_payers ep JOIN expenses e ON e.id = ep.expense_id WHERE e.event_id = ?`),
      q(`SELECT * FROM settlements WHERE event_id = ?`),
      q(`SELECT * FROM consolidation_assignments WHERE event_id = ?`),
      q(`SELECT * FROM activities WHERE event_id = ? ORDER BY position ASC`),
      q(`SELECT ap.* FROM activity_participants ap JOIN activities a ON a.id = ap.activity_id WHERE a.event_id = ?`),
    ]);
    return { expenseExtras, expensePayers, settlements, consolidations, activities, activityParticipants };
  }

  /** Registros del evento todavía pendientes de subir a la nube. */
  async countPendingSyncForEvent(eventId: string): Promise<number> {
    if (!this.db) throw new Error('Database not initialized');
    const queries = [
      `SELECT COUNT(*) AS c FROM events WHERE id = ? AND sync_status = 'pending'`,
      `SELECT COUNT(*) AS c FROM expenses WHERE event_id = ? AND sync_status = 'pending'`,
      `SELECT COUNT(*) AS c FROM splits WHERE sync_status = 'pending' AND expense_id IN (SELECT id FROM expenses WHERE event_id = ?)`,
      `SELECT COUNT(*) AS c FROM settlements WHERE event_id = ? AND sync_status = 'pending'`,
      `SELECT COUNT(*) AS c FROM activities WHERE event_id = ? AND sync_status = 'pending'`,
      `SELECT COUNT(*) AS c FROM activity_participants WHERE sync_status = 'pending' AND activity_id IN (SELECT id FROM activities WHERE event_id = ?)`,
      `SELECT COUNT(*) AS c FROM participants WHERE sync_status = 'pending' AND id IN (SELECT participant_id FROM event_participants WHERE event_id = ?)`,
      `SELECT COUNT(*) AS c FROM event_participants WHERE event_id = ? AND sync_status = 'pending'`,
    ];
    let total = 0;
    for (const sql of queries) {
      try {
        const row: any = await this.db.getFirstAsync(sql, [eventId]);
        total += row?.c || 0;
      } catch { /* tabla/columna ausente: ignorar */ }
    }
    return total;
  }

  /** Guarda o actualiza un registro de share enviado en event_shares. */
  async saveEventShare(shareId: string, eventId: string, direction: 'sent' | 'received', role: 'editor' | 'viewer', ownerName?: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT OR REPLACE INTO event_shares (id, event_id, direction, role, owner_name, synced_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [shareId, eventId, direction, role, ownerName || null, now, now]
    );
  }

  /** Retorna todos los registros de event_shares para un evento. */
  async getEventShares(eventId?: string): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');
    if (eventId) {
      return await this.db.getAllAsync(
        `SELECT * FROM event_shares WHERE event_id = ? ORDER BY created_at DESC`,
        [eventId]
      );
    }
    return await this.db.getAllAsync(`SELECT * FROM event_shares ORDER BY created_at DESC`);
  }

  // ==================== Activities (Organización) ====================

  private _mapActivityRow(row: any, assignedParticipantIds: string[] = []): Activity {
    return {
      id: row.id,
      eventId: row.event_id,
      title: row.title,
      description: row.description || undefined,
      icon: row.icon || undefined,
      position: row.position ?? 0,
      createdByUserId: row.created_by_user_id || undefined,
      createdAt: row.created_at || undefined,
      updatedAt: row.updated_at || undefined,
      assignedParticipantIds,
    };
  }

  async getActivitiesByEvent(eventId: string): Promise<Activity[]> {
    if (!this.db) throw new Error('Database not initialized');
    const rows = await this.db.getAllAsync(
      `SELECT * FROM activities WHERE event_id = ? ORDER BY position ASC, created_at ASC`,
      [eventId]
    ) as any[];
    const links = await this.db.getAllAsync(
      `SELECT ap.activity_id, ap.participant_id FROM activity_participants ap
       INNER JOIN activities a ON a.id = ap.activity_id
       WHERE a.event_id = ?`,
      [eventId]
    ) as any[];
    const byActivity: Record<string, string[]> = {};
    for (const l of links) {
      (byActivity[l.activity_id] ||= []).push(l.participant_id);
    }
    return rows.map((row) => this._mapActivityRow(row, byActivity[row.id] || []));
  }

  async createActivity(activity: Activity): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO activities (id, event_id, title, description, icon, position, created_by_user_id, created_at, updated_at, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        activity.id,
        activity.eventId,
        activity.title,
        activity.description || null,
        activity.icon || null,
        activity.position ?? 0,
        activity.createdByUserId || null,
        activity.createdAt || now,
        activity.updatedAt || now,
      ]
    );
    if (activity.assignedParticipantIds && activity.assignedParticipantIds.length > 0) {
      await this.setActivityParticipants(activity.id, activity.assignedParticipantIds);
    }
  }

  async updateActivity(activityId: string, updates: Partial<Activity>): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    const now = new Date().toISOString();
    const fields: string[] = [];
    const values: any[] = [];
    if (updates.title !== undefined) { fields.push('title = ?'); values.push(updates.title); }
    if (updates.description !== undefined) { fields.push('description = ?'); values.push(updates.description || null); }
    if (updates.icon !== undefined) { fields.push('icon = ?'); values.push(updates.icon || null); }
    if (updates.position !== undefined) { fields.push('position = ?'); values.push(updates.position); }
    fields.push('updated_at = ?'); values.push(now);
    fields.push(`sync_status = 'pending'`);
    values.push(activityId);
    await this.db.runAsync(
      `UPDATE activities SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    if (updates.assignedParticipantIds !== undefined) {
      await this.setActivityParticipants(activityId, updates.assignedParticipantIds);
    }
  }

  async deleteActivity(activityId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    await this.setActivityParticipants(activityId, []);
    await this.db.runAsync(`DELETE FROM activities WHERE id = ?`, [activityId]);
    await this._recordDeletion('activities', activityId); // si no, el próximo pull la trae de vuelta
  }

  async setActivityParticipants(activityId: string, participantIds: string[]): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    const now = new Date().toISOString();
    const current = await this.db.getAllAsync(
      `SELECT id, participant_id FROM activity_participants WHERE activity_id = ?`, [activityId]
    ) as Array<{ id: string; participant_id: string }>;
    // Solo se tocan las asignaciones que cambian; las quitadas se propagan a la nube
    for (const row of current.filter(r => !participantIds.includes(r.participant_id))) {
      await this.db.runAsync(`DELETE FROM activity_participants WHERE id = ?`, [row.id]);
      await this._recordDeletion('activity_participants', row.id);
    }
    const assigned = new Set(current.map(r => r.participant_id));
    for (const pid of participantIds.filter(id => !assigned.has(id))) {
      await this.db.runAsync(
        `INSERT OR IGNORE INTO activity_participants (id, activity_id, participant_id, created_at, sync_status)
         VALUES (?, ?, ?, ?, 'pending')`,
        [generateId(), activityId, pid, now]
      );
    }
  }

  // ==================== Activity Templates ====================

  private _mapActivityTemplateRow(row: any): ActivityTemplate {
    let tasks: string[] = [];
    try {
      tasks = JSON.parse(row.tasks || '[]');
    } catch {
      tasks = [];
    }
    return {
      id: row.id,
      userId: row.user_id,
      name: row.name,
      tasks,
      createdAt: row.created_at || undefined,
      updatedAt: row.updated_at || undefined,
    };
  }

  async getActivityTemplates(userId: string): Promise<ActivityTemplate[]> {
    if (!this.db) throw new Error('Database not initialized');
    const rows = await this.db.getAllAsync(
      `SELECT * FROM activity_templates WHERE user_id = ? ORDER BY created_at ASC`,
      [userId]
    ) as any[];
    return rows.map((row) => this._mapActivityTemplateRow(row));
  }

  async createActivityTemplate(template: ActivityTemplate): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT INTO activity_templates (id, user_id, name, tasks, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        template.id,
        template.userId,
        template.name,
        JSON.stringify(template.tasks || []),
        template.createdAt || now,
        template.updatedAt || now,
      ]
    );
  }

  async updateActivityTemplate(templateId: string, updates: Partial<ActivityTemplate>): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    const now = new Date().toISOString();
    const fields: string[] = [];
    const values: any[] = [];
    if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name); }
    if (updates.tasks !== undefined) { fields.push('tasks = ?'); values.push(JSON.stringify(updates.tasks)); }
    fields.push('updated_at = ?'); values.push(now);
    values.push(templateId);
    await this.db.runAsync(
      `UPDATE activity_templates SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
  }

  async deleteActivityTemplate(templateId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    await this.db.runAsync(`DELETE FROM activity_templates WHERE id = ?`, [templateId]);
    await this._recordDeletion('activity_templates', templateId);
  }

  async saveActivityTemplate(template: ActivityTemplate): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    const now = new Date().toISOString();
    await this.db.runAsync(
      `INSERT OR REPLACE INTO activity_templates (id, user_id, name, tasks, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [template.id, template.userId, template.name, JSON.stringify(template.tasks || []), template.createdAt || now, template.updatedAt || now]
    );
  }

  async removeActivityTemplate(templateId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    await this.db.runAsync(`DELETE FROM activity_templates WHERE id = ?`, [templateId]);
  }

  async getDeletedActivityTemplateIds(): Promise<string[]> {
    if (!this.db) return [];
    const rows = await this.db.getAllAsync(`SELECT record_id FROM deletions WHERE table_name = 'activity_templates'`) as any[];
    return rows.map((row) => row.record_id);
  }

  // Participants CRUD
  async createParticipant(participant: Participant): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `INSERT INTO participants (id, name, nickname, email, phone, alias_cbu, avatar, is_active, participant_type, user_id, created_by_user_id, is_public, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          participant.id,
          participant.name,
          participant.nickname?.trim() || null,
          participant.email || null,
          participant.phone || null,
          participant.alias_cbu || null,
          participant.avatar || null,
          participant.isActive ? 1 : 0,
          participant.participantType || 'temporary',
          participant.userId || null,
          participant.createdByUserId || null,
          participant.isPublic ? 1 : 0,
          participant.createdAt || new Date().toISOString(),
          participant.updatedAt || new Date().toISOString()
        ]
      );
    } catch (error) {
      // Sumar a un evento a alguien que ya existe pasa por acá y quien llama lo ignora: no es un error
      if (!(error as Error).message?.includes('UNIQUE constraint failed: participants.id')) {
        console.error('❌ Error creating participant:', error);
      }
      throw error;
    }
  }

  async getParticipants(): Promise<Participant[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync('SELECT * FROM participants WHERE is_active = 1');
      return result.map((row: any) => this._mapParticipantRow(row)).sort(byName);
    } catch (error) {
      console.error('❌ Error getting participants:', error);
      throw error;
    }
  }

  async getParticipantById(participantId: string): Promise<Participant | null> {
    if (!this.db || !this.isInitialized) {
      console.error('❌ Database not ready in getParticipantById. Initialized:', this.isInitialized);
      return null;
    }

    try {
      console.log(`📥 Getting participant by ID: ${participantId}`);
      const result = await this.db.getFirstAsync(
        'SELECT * FROM participants WHERE id = ? AND is_active = 1',
        [participantId]
      ) as any;
      
      if (!result) {
        console.log(`❌ Participant not found: ${participantId}`);
        return null;
      }

      return this._mapParticipantRow(result);
    } catch (error) {
      console.error('❌ Error getting participant by ID:', error);
      return null;
    }
  }

  async getExpenses(): Promise<Expense[]> {
    if (!this.db || !this.isInitialized) {
      console.error('❌ Database not ready in getExpenses. Initialized:', this.isInitialized);
      return []; // Return empty array instead of throwing
    }

    try {
      console.log('📥 Getting all expenses...');
      const result = await this.db.getAllAsync(
        'SELECT * FROM expenses WHERE is_active = 1 ORDER BY date DESC'
      );
      
      console.log(`✅ Found ${result.length} expenses`);

      if (result.length === 0) return [];

      // Fetch all expense_payers and hydrate payers field
      const payersResult = await this.db.getAllAsync(
        `SELECT ep.expense_id, ep.participant_id, ep.amount, COALESCE(NULLIF(p.nickname, ''), p.name) as participant_name
         FROM expense_payers ep
         JOIN participants p ON ep.participant_id = p.id`
      ) as any[];

      const payersMap = new Map<string, { participantId: string; participantName: string; amount: number }[]>();
      for (const row of payersResult) {
        const list = payersMap.get(row.expense_id) || [];
        list.push({ participantId: row.participant_id, participantName: row.participant_name, amount: row.amount });
        payersMap.set(row.expense_id, list);
      }
      
      return result.map((row: any) => ({
        id: row.id,
        eventId: row.event_id,
        description: row.description,
        amount: row.amount,
        currency: row.currency,
        date: row.date,
        category: row.category,
        payerId: row.payer_id,
        receiptImage: row.receipt_image,
        isActive: row.is_active === 1,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        payers: payersMap.get(row.id) || undefined
      }));
    } catch (error) {
      console.error('❌ Error getting expenses:', error);
      throw error;
    }
  }

  // Get only friends (permanent participants)
  async getFriends(): Promise<Participant[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync(
        'SELECT * FROM participants WHERE is_active = 1 AND participant_type = ?',
        ['friend']
      );
      return result.map((row: any) => this._mapParticipantRow(row)).sort(byName);
    } catch (error) {
      console.error('❌ Error getting friends:', error);
      throw error;
    }
  }

  /** Id de Supabase enlazado a una cuenta local, si tiene */
  private async _cloudIdOf(userId: string): Promise<string | null> {
    const row = await this.db!.getFirstAsync<{ supabase_user_id: string | null }>(
      'SELECT supabase_user_id FROM users WHERE id = ?',
      [userId]
    );
    return row?.supabase_user_id || null;
  }

  // Get friends visible to a specific user: own friends + public friends of others
  async getFriendsByUser(userId: string): Promise<Participant[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const cloudId = (await this._cloudIdOf(userId)) || userId;
      const result = await this.db.getAllAsync(
        `SELECT * FROM participants
         WHERE is_active = 1 AND participant_type = 'friend'
           AND (created_by_user_id IN (?, ?) OR is_public = 1 OR created_by_user_id IS NULL)`,
        [userId, cloudId]
      );
      return result.map((row: any) => asLocalOwner(this._mapParticipantRow(row), userId, cloudId)).sort(byName);
    } catch (error) {
      console.error('❌ Error getting friends by user:', error);
      throw error;
    }
  }

  // Find a participant that represents a registered user
  async getParticipantByUserId(userId: string): Promise<Participant | null> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const cloudId = (await this._cloudIdOf(userId)) || userId;
      const row = await this.db.getFirstAsync(
        `SELECT * FROM participants WHERE user_id IN (?, ?) AND participant_type = 'friend' AND is_active = 1 LIMIT 1`,
        [userId, cloudId]
      ) as any;
      return row ? asLocalOwner(this._mapParticipantRow(row), userId, cloudId) : null;
    } catch (error) {
      console.error('❌ Error getting participant by userId:', error);
      return null;
    }
  }

  // Increment usage counter when a participant is added to an event
  async incrementParticipantUsage(participantId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `UPDATE participants SET times_used = times_used + 1, last_used_at = ? WHERE id = ?`,
        [new Date().toISOString(), participantId]
      );
    } catch (error) {
      console.error('❌ Error incrementing participant usage:', error);
    }
  }

  // Row mapper helper
  private _mapParticipantRow(row: any): Participant {
    return {
      id: row.id,
      name: row.name,
      nickname: row.nickname || undefined,
      email: row.email,
      phone: row.phone,
      alias_cbu: row.alias_cbu,
      avatar: row.avatar,
      isActive: row.is_active === 1,
      participantType: row.participant_type,
      userId: row.user_id || undefined,
      createdByUserId: row.created_by_user_id || undefined,
      isPublic: row.is_public === 1,
      timesUsed: row.times_used || 0,
      lastUsedAt: row.last_used_at || undefined,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  // Update participant type (convert temporary to friend or vice versa)
  async updateParticipantType(id: string, type: 'friend' | 'temporary'): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        'UPDATE participants SET participant_type = ?, updated_at = ? WHERE id = ?',
        [type, new Date().toISOString(), id]
      );
      console.log(`✅ Participant ${id} updated to ${type}`);
    } catch (error) {
      console.error('❌ Error updating participant type:', error);
      throw error;
    }
  }

  // Update participant information
  async updateParticipant(id: string, updates: Partial<Participant>): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const fields: string[] = [];
      const values: any[] = [];

      if (updates.name !== undefined) {
        fields.push('name = ?');
        values.push(updates.name);
      }
      if ('nickname' in updates) {
        fields.push('nickname = ?');
        values.push(updates.nickname?.trim() || null);
      }
      if ('email' in updates) {
        fields.push('email = ?');
        values.push(updates.email || null);
      }
      if ('phone' in updates) {
        fields.push('phone = ?');
        values.push(updates.phone || null);
      }
      if ('alias_cbu' in updates) {
        fields.push('alias_cbu = ?');
        values.push(updates.alias_cbu || null);
      }
      if ('avatar' in updates) {
        fields.push('avatar = ?');
        values.push(updates.avatar || null);
      }
      if (updates.participantType !== undefined) {
        fields.push('participant_type = ?');
        values.push(updates.participantType);
      }
      if ('isPublic' in updates) {
        fields.push('is_public = ?');
        values.push(updates.isPublic ? 1 : 0);
      }
      if ('userId' in updates) {
        fields.push('user_id = ?');
        values.push(updates.userId || null);
      }
      if ('createdByUserId' in updates) {
        fields.push('created_by_user_id = ?');
        values.push(updates.createdByUserId || null);
      }

      fields.push('updated_at = ?');
      values.push(new Date().toISOString());
      // Marcar pendiente para que el push lo suba a Supabase
      fields.push("sync_status = 'pending'");
      values.push(id);

      await this.db.runAsync(
        `UPDATE participants SET ${fields.join(', ')} WHERE id = ?`,
        values
      );
      console.log(`✅ Participant ${id} updated successfully`);
    } catch (error) {
      console.error('❌ Error updating participant:', error);
      throw error;
    }
  }

  // Registra una eliminación local (tombstone) para propagarla a Supabase en el push.
  private async _recordDeletion(table: string, recordId: string): Promise<void> {
    if (!this.db || !recordId) return;
    try {
      await this.db.runAsync(
        `INSERT OR REPLACE INTO deletions (id, table_name, record_id, deleted_at) VALUES (?, ?, ?, ?)`,
        [`${table}:${recordId}`, table, recordId, new Date().toISOString()]
      );
    } catch (e) {
      console.warn('⚠️ recordDeletion:', (e as any)?.message);
    }
  }

  // Delete participant (only if not used in any events)
  async deleteParticipant(id: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Check if participant is used in any event
      const result = await this.db.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) as count FROM event_participants WHERE participant_id = ?',
        [id]
      );

      if (result && result.count > 0) {
        throw new Error('Cannot delete participant: still used in events');
      }

      await this.db.runAsync('DELETE FROM participants WHERE id = ?', [id]);
      await this._recordDeletion('participants', id);
      console.log(`✅ Participant ${id} deleted successfully`);
    } catch (error) {
      console.error('❌ Error deleting participant:', error);
      throw error;
    }
  }

  // Event Participants CRUD
  async addParticipantToEvent(eventParticipant: EventParticipant): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `INSERT INTO event_participants (id, event_id, participant_id, role, balance, joined_at, parent_participant_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          eventParticipant.id,
          eventParticipant.eventId,
          eventParticipant.participantId,
          eventParticipant.role,
          eventParticipant.balance || 0,
          eventParticipant.joinedAt || new Date().toISOString(),
          eventParticipant.parentParticipantId || null
        ]
      );
    } catch (error) {
      console.error('❌ Error adding participant to event:', error);
      throw error;
    }
  }

  async getEventParticipants(eventId: string): Promise<(Participant & { role: EventParticipant['role']; balance: number; joinedAt: string })[]> {
    if (!this.db || !this.isInitialized) {
      console.error('❌ Database not ready in getEventParticipants. Initialized:', this.isInitialized);
      return []; // Return empty array instead of throwing
    }

    try {
      console.log(`📥 Getting participants for event: ${eventId}`);
      const result = await this.db.getAllAsync(
        `SELECT p.*, ep.role, ep.balance, ep.joined_at, ep.parent_participant_id
         FROM participants p
         JOIN event_participants ep ON p.id = ep.participant_id
         WHERE ep.event_id = ? AND p.is_active = 1`,
        [eventId]
      );
      
      console.log(`✅ Found ${result.length} participants for event ${eventId}`);
      
      return result.map((row: any) => ({
        id: row.id,
        name: row.name,
        nickname: row.nickname || undefined,
        email: row.email,
        phone: row.phone,
        alias_cbu: row.alias_cbu,
        avatar: row.avatar,
        isActive: row.is_active === 1,
        participantType: row.participant_type || 'temporary',
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        role: row.role,
        balance: row.balance,
        joinedAt: row.joined_at,
        userId: row.user_id || undefined,
        parentParticipantId: row.parent_participant_id || undefined
      })).sort(byName);
    } catch (error) {
      console.error('❌ Error getting event participants:', error);
      console.error('❌ Event ID:', eventId);
      console.error('❌ Database state:', this.db ? 'initialized' : 'null');
      return []; // Return empty array instead of throwing
    }
  }

  // Expenses CRUD
  async createExpense(expense: Expense): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `INSERT INTO expenses (id, event_id, description, amount, currency, original_amount, conversion_rate, date, category, payer_id, receipt_image, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          expense.id,
          expense.eventId,
          expense.description,
          expense.amount,
          expense.currency,
          expense.originalAmount ?? null,
          expense.conversionRate ?? 1.0,
          expense.date,
          expense.category || null,
          expense.payerId,
          expense.receiptImage || null,
          expense.isActive ? 1 : 0,
          expense.createdAt || new Date().toISOString(),
          expense.updatedAt || new Date().toISOString()
        ]
      );

      // 🔄 RECALCULAR LIQUIDACIONES AUTOMÁTICAMENTE
      await this.recalculateSettlementsForEvent(expense.eventId);
      
    } catch (error) {
      console.error('❌ Error creating expense:', error);
      throw error;
    }
  }

  // Función auxiliar para crear expense sin recalcular automáticamente (para el flujo con splits)
  async createExpenseWithoutRecalculation(expense: Expense): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `INSERT INTO expenses (id, event_id, description, amount, currency, original_amount, conversion_rate, date, category, payer_id, receipt_image, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          expense.id,
          expense.eventId,
          expense.description,
          expense.amount,
          expense.currency,
          expense.originalAmount ?? null,
          expense.conversionRate ?? 1.0,
          expense.date,
          expense.category || null,
          expense.payerId,
          expense.receiptImage || null,
          expense.isActive !== false ? 1 : 0,
          expense.createdAt || new Date().toISOString(),
          expense.updatedAt || new Date().toISOString()
        ]
      );

      // Insert multi-payer rows if provided
      if (expense.payers && expense.payers.length > 0) {
        const now = new Date().toISOString();
        for (const payer of expense.payers) {
          const payerRowId = `ep_${expense.id}_${payer.participantId}`;
          await this.db.runAsync(
            'INSERT INTO expense_payers (id, expense_id, participant_id, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
            [payerRowId, expense.id, payer.participantId, payer.amount, now, now]
          );
        }
      }

      // NO recalcular automáticamente - se hará manualmente después de crear splits
      
    } catch (error) {
      console.error('❌ Error creating expense (without recalculation):', error);
      throw error;
    }
  }

  async getExpensesByEvent(eventId: string): Promise<Expense[]> {
    if (!this.db || !this.isInitialized) {
      console.error('❌ Database not ready in getExpensesByEvent. Initialized:', this.isInitialized);
      return []; // Return empty array instead of throwing
    }

    try {
      console.log(`📥 Getting expenses for event: ${eventId}`);
      const result = await this.db.getAllAsync(
        'SELECT * FROM expenses WHERE event_id = ? AND is_active = 1 ORDER BY date DESC',
        [eventId]
      );
      
      console.log(`✅ Found ${result.length} expenses for event ${eventId}`);

      // Fetch all expense_payers for this event in one query
      const payersResult = await this.db.getAllAsync(
        `SELECT ep.expense_id, ep.participant_id, ep.amount, COALESCE(NULLIF(p.nickname, ''), p.name) as participant_name
         FROM expense_payers ep
         JOIN participants p ON ep.participant_id = p.id
         WHERE ep.expense_id IN (SELECT id FROM expenses WHERE event_id = ? AND is_active = 1)`,
        [eventId]
      ) as any[];

      // Build a map: expenseId → payers[]
      const payersMap = new Map<string, { participantId: string; participantName: string; amount: number }[]>();
      for (const row of payersResult) {
        const list = payersMap.get(row.expense_id) || [];
        list.push({ participantId: row.participant_id, participantName: row.participant_name, amount: row.amount });
        payersMap.set(row.expense_id, list);
      }
      
      return result.map((row: any) => ({
        id: row.id,
        eventId: row.event_id,
        description: row.description,
        amount: row.amount,
        currency: row.currency,
        originalAmount: row.original_amount ?? undefined,
        conversionRate: row.conversion_rate ?? 1,
        date: row.date,
        category: row.category,
        payerId: row.payer_id,
        receiptImage: row.receipt_image,
        isActive: row.is_active === 1,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        payers: payersMap.get(row.id) || undefined
      }));
    } catch (error) {
      console.error('❌ Error getting expenses by event:', error);
      throw error;
    }
  }

  // Splits CRUD
  async createSplit(split: Split): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        `INSERT OR REPLACE INTO splits (id, expense_id, participant_id, amount, percentage, type, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          split.id,
          split.expenseId,
          split.participantId,
          split.amount,
          split.percentage || null,
          split.type || 'equal',
          split.createdAt || new Date().toISOString(),
          split.updatedAt || new Date().toISOString()
        ]
      );
    } catch (error) {
      console.error('❌ Error creating split:', error);
      throw error;
    }
  }

  async getSplitsByExpense(expenseId: string): Promise<Split[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync(
        'SELECT * FROM splits WHERE expense_id = ?',
        [expenseId]
      );
      
      return result.map((row: any) => ({
        id: row.id,
        expenseId: row.expense_id,
        participantId: row.participant_id,
        amount: row.amount,
        percentage: row.percentage,
        type: row.type,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));
    } catch (error) {
      console.error('❌ Error getting splits by expense:', error);
      throw error;
    }
  }

  async getSplitsByEvent(eventId: string): Promise<Split[]> {
    if (!this.db || !this.isInitialized) {
      console.error('❌ Database not ready in getSplitsByEvent. Initialized:', this.isInitialized);
      return []; // Return empty array instead of throwing
    }

    try {
      console.log(`📥 Getting splits for event: ${eventId}`);
      const result = await this.db.getAllAsync(`
        SELECT s.* FROM splits s
        INNER JOIN expenses e ON s.expense_id = e.id
        WHERE e.event_id = ?
      `, [eventId]);
      
      console.log(`✅ Found ${result.length} splits for event ${eventId}`);
      
      return result.map((row: any) => ({
        id: row.id,
        expenseId: row.expense_id,
        participantId: row.participant_id,
        amount: row.amount,
        percentage: row.percentage,
        type: row.type,
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));
    } catch (error) {
      console.error('❌ Error getting splits by event:', error);
      console.error('❌ Event ID:', eventId);
      console.error('❌ Database state:', this.db ? 'initialized' : 'null');
      return []; // Return empty array instead of throwing
    }
  }

  async getSplits(): Promise<Split[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log('📥 Getting all splits');
      const rows = await this.db.getAllAsync(
        `SELECT * FROM splits ORDER BY created_at DESC`
      );
      
      const splits: Split[] = (rows as any[]).map((row: any) => ({
        id: row.id,
        expenseId: row.expense_id,
        participantId: row.participant_id,
        amount: row.amount,
        isPaid: Boolean(row.is_paid),
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));

      console.log(`📊 Got ${splits.length} splits`);
      return splits;
    } catch (error) {
      console.error('❌ Error getting all splits:', error);
      throw error;
    }
  }

  // Transactions CRUD (DEPRECATED - usar settlements)
  async createTransaction(transaction: any): Promise<void> {
    console.warn('⚠️ createTransaction is deprecated. Use createSettlement instead.');
    
    // Convertir transaction a settlement
    const settlement = {
      id: transaction.id,
      eventId: transaction.eventId,
      fromParticipantId: transaction.fromParticipantId,
      fromParticipantName: transaction.fromParticipantName,
      toParticipantId: transaction.toParticipantId,
      toParticipantName: transaction.toParticipantName,
      amount: transaction.amount,
      isPaid: transaction.status === 'confirmed',
      paidAt: transaction.confirmedAt,
      receiptImage: transaction.receiptImage,
      notes: transaction.notes,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt
    };
    
    await this.createSettlement(settlement);
  }

  // Método legacy para compatibilidad con Payment
  async createPayment(payment: Payment): Promise<void> {
    console.warn('⚠️ createPayment is deprecated. Payments are now handled as paid settlements.');
    
    // Crear un settlement marcado como pagado
    const settlement = {
      id: payment.id,
      eventId: payment.eventId,
      fromParticipantId: payment.fromParticipantId,
      fromParticipantName: 'Manual Payment',
      toParticipantId: payment.toParticipantId,
      toParticipantName: 'Manual Payment',
      amount: payment.amount,
      isPaid: payment.isConfirmed,
      paidAt: payment.isConfirmed ? payment.date : null,
      receiptImage: payment.receiptImage,
      notes: payment.notes,
      createdAt: payment.createdAt || new Date().toISOString(),
      updatedAt: payment.updatedAt || new Date().toISOString()
    };
    await this.createSettlement(settlement);
  }

  async getPaymentsByEvent(eventId: string): Promise<Payment[]> {
    if (!this.db || !this.isInitialized) {
      console.error('❌ Database not ready in getPaymentsByEvent. Initialized:', this.isInitialized);
      return []; // Return empty array instead of throwing
    }

    try {
      console.log(`📥 Getting payments for event: ${eventId}`);
      // Obtener settlements pagados como payments para compatibilidad
      const result = await this.db.getAllAsync(
        'SELECT * FROM settlements WHERE event_id = ? AND is_paid = 1 ORDER BY paid_at DESC',
        [eventId]
      );
      
      console.log(`✅ Found ${result.length} payments (paid settlements) for event ${eventId}`);
      
      return result.map((row: any) => ({
        id: `settlement_payment_${row.id}`,
        eventId: row.event_id,
        fromParticipantId: row.from_participant_id,
        toParticipantId: row.to_participant_id,
        amount: row.amount,
        date: row.paid_at || row.updated_at,
        notes: row.notes || 'Pago de liquidación',
        receiptImage: row.receipt_image,
        isConfirmed: true, // Los settlements pagados siempre están confirmados
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));
    } catch (error) {
      console.error('❌ Error getting payments by event:', error);
      console.error('❌ Event ID:', eventId);
      console.error('❌ Database state:', this.db ? 'initialized' : 'null');
      return []; // Return empty array instead of throwing
    }
  }

  async getTransactionsByEvent(eventId: string, type?: 'calculated' | 'manual' | 'payment'): Promise<any[]> {
    if (!this.db || !this.isInitialized) {
      console.error('❌ Database not ready in getTransactionsByEvent. Initialized:', this.isInitialized);
      return [];
    }

    try {
      // Con la nueva estructura, solo tenemos settlements
      // 'calculated' = todos los settlements
      // 'payment' = settlements pagados (is_paid = 1)
      // 'manual' = no aplica, devolvemos array vacío para compatibilidad
      
      if (type === 'manual') {
        console.log(`⚠️ Manual transactions no longer exist, returning empty array`);
        return [];
      }
      
      let query = 'SELECT * FROM settlements WHERE event_id = ?';
      let params = [eventId];
      
      if (type === 'payment') {
        query += ' AND is_paid = 1';
      }
      
      query += ' ORDER BY created_at DESC';
      
      const settlements = await this.db.getAllAsync(query, params);
      
      return settlements.map((s: any) => ({
        id: s.id,
        eventId: s.event_id,
        fromParticipantId: s.from_participant_id,
        fromParticipantName: s.from_participant_name,
        toParticipantId: s.to_participant_id,
        toParticipantName: s.to_participant_name,
        amount: s.amount,
        type: type || 'calculated',
        status: s.is_paid ? 'confirmed' : 'pending',
        date: s.paid_at || s.created_at,
        notes: s.notes,
        receiptImage: s.receipt_image,
        createdAt: s.created_at,
        updatedAt: s.updated_at,
        confirmedAt: s.confirmed_at,
        // Campos legacy para compatibilidad
        isConfirmed: s.status === 'confirmed',
        isPaid: s.status === 'confirmed'
      }));
    } catch (error) {
      console.error('❌ Error getting transactions by event:', error);
      return [];
    }
  }

  async updatePayment(paymentId: string, updates: Partial<Payment>): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const updateFields: string[] = [];
      const values: any[] = [];

      if (updates.notes !== undefined) {
        updateFields.push('notes = ?');
        values.push(updates.notes);
      }
      if (updates.receiptImage !== undefined) {
        updateFields.push('receipt_image = ?');
        values.push(updates.receiptImage);
      }
      if (updates.isConfirmed !== undefined) {
        updateFields.push('status = ?');
        values.push(updates.isConfirmed ? 'confirmed' : 'pending');
        if (updates.isConfirmed) {
          updateFields.push('confirmed_at = ?');
          values.push(new Date().toISOString());
        } else {
          updateFields.push('confirmed_at = ?');
          values.push(null);
        }
      }

      updateFields.push('updated_at = ?');
      values.push(new Date().toISOString());
      values.push(paymentId);

      await this.db.runAsync(
        `UPDATE transactions SET ${updateFields.join(', ')} WHERE id = ? AND type = 'manual'`,
        values
      );
    } catch (error) {
      console.error('❌ Error updating payment:', error);
      throw error;
    }
  }

  async updateTransaction(transactionId: string, updates: any): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const updateFields: string[] = [];
      const values: any[] = [];

      if (updates.amount !== undefined) {
        updateFields.push('amount = ?');
        values.push(updates.amount);
      }
      if (updates.status !== undefined) {
        updateFields.push('status = ?');
        values.push(updates.status);
        // Auto-set confirmed_at when status becomes confirmed
        if (updates.status === 'confirmed') {
          updateFields.push('confirmed_at = ?');
          values.push(updates.confirmedAt || new Date().toISOString());
        } else if (updates.status === 'pending' || updates.status === 'cancelled') {
          updateFields.push('confirmed_at = ?');
          values.push(null);
        }
      }
      if (updates.date !== undefined) {
        updateFields.push('date = ?');
        values.push(updates.date);
      }
      if (updates.notes !== undefined) {
        updateFields.push('notes = ?');
        values.push(updates.notes || null);
      }
      if (updates.receiptImage !== undefined) {
        updateFields.push('receipt_image = ?');
        values.push(updates.receiptImage || null);
      }
      if (updates.fromParticipantName !== undefined) {
        updateFields.push('from_participant_name = ?');
        values.push(updates.fromParticipantName);
      }
      if (updates.toParticipantName !== undefined) {
        updateFields.push('to_participant_name = ?');
        values.push(updates.toParticipantName);
      }

      updateFields.push('updated_at = ?');
      values.push(new Date().toISOString());
      values.push(transactionId);

      await this.db.runAsync(
        `UPDATE transactions SET ${updateFields.join(', ')} WHERE id = ?`,
        values
      );
      console.log('✅ Transaction updated successfully');
    } catch (error) {
      console.error('❌ Error updating transaction:', error);
      throw error;
    }
  }

  // Settlements CRUD - Nueva implementación simplificada
  async createSettlement(settlement: any): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Obtener el estado actual del evento si no se proporciona
      let eventStatus = settlement.eventStatus;
      if (!eventStatus) {
        const event = await this.getEventById(settlement.eventId);
        eventStatus = event?.status || 'active';
      }
      
      await this.db.runAsync(
        `INSERT INTO settlements (
          id, event_id, from_participant_id, from_participant_name,
          to_participant_id, to_participant_name, amount, is_paid, paid_at,
          event_status, receipt_image, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          settlement.id, settlement.eventId, settlement.fromParticipantId, settlement.fromParticipantName,
          settlement.toParticipantId, settlement.toParticipantName, settlement.amount,
          settlement.isPaid ? 1 : 0, settlement.paidAt || null,
          eventStatus,
          settlement.receiptImage || null, settlement.notes || null,
          settlement.createdAt || new Date().toISOString(),
          settlement.updatedAt || new Date().toISOString()
        ]
      );
      console.log('✅ Settlement created successfully');
    } catch (error) {
      console.error('❌ Error creating settlement:', error);
      throw error;
    }
  }

  async getSettlementsByEvent(eventId: string): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const settlements = await this.db.getAllAsync(
        'SELECT * FROM settlements WHERE event_id = ? ORDER BY created_at DESC',
        [eventId]
      );

      return settlements.map((s: any) => ({
        id: s.id,
        eventId: s.event_id,
        fromParticipantId: s.from_participant_id,
        fromParticipantName: s.from_participant_name,
        toParticipantId: s.to_participant_id,
        toParticipantName: s.to_participant_name,
        amount: s.amount,
        isPaid: s.is_paid === 1,
        paidAt: s.paid_at,
        eventStatus: s.event_status || 'active',
        receiptImage: s.receipt_image,
        notes: s.notes,
        createdAt: s.created_at,
        updatedAt: s.updated_at
      }));
    } catch (error) {
      console.error('❌ Error getting settlements:', error);
      return [];
    }
  }

  async updateSettlement(settlementId: string, updates: any): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const updateFields: string[] = [];
      const values: any[] = [];

      if (updates.amount !== undefined) {
        updateFields.push('amount = ?');
        values.push(updates.amount);
      }
      if (updates.eventStatus !== undefined) {
        updateFields.push('event_status = ?');
        values.push(updates.eventStatus);
      }
      if (updates.isPaid !== undefined) {
        updateFields.push('is_paid = ?');
        values.push(updates.isPaid ? 1 : 0);
      }
      if (updates.paidAt !== undefined) {
        updateFields.push('paid_at = ?');
        values.push(updates.paidAt);
      }
      if (updates.receiptImage !== undefined) {
        updateFields.push('receipt_image = ?');
        values.push(updates.receiptImage);
      }
      if (updates.notes !== undefined) {
        updateFields.push('notes = ?');
        values.push(updates.notes);
      }
      if (updates.fromParticipantName !== undefined) {
        updateFields.push('from_participant_name = ?');
        values.push(updates.fromParticipantName);
      }
      if (updates.toParticipantName !== undefined) {
        updateFields.push('to_participant_name = ?');
        values.push(updates.toParticipantName);
      }

      if (updateFields.length === 0) {
        console.log('⚠️ No updates provided for settlement');
        return;
      }

      // Siempre actualizar updated_at
      updateFields.push('updated_at = ?');
      values.push(new Date().toISOString());
      // Marcar pendiente para que el push lo suba a Supabase
      updateFields.push("sync_status = 'pending'");

      values.push(settlementId);

      await this.db.runAsync(
        `UPDATE settlements SET ${updateFields.join(', ')} WHERE id = ?`,
        values
      );

      console.log('✅ Settlement updated successfully');
    } catch (error) {
      console.error('❌ Error updating settlement:', error);
      throw error;
    }
  }

  async getSettlementById(settlementId: string): Promise<any | null> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const settlement = await this.db.getFirstAsync(
        'SELECT * FROM settlements WHERE id = ?',
        [settlementId]
      ) as any;

      if (!settlement) return null;

      return {
        id: settlement.id,
        eventId: settlement.event_id,
        fromParticipantId: settlement.from_participant_id,
        fromParticipantName: settlement.from_participant_name,
        toParticipantId: settlement.to_participant_id,
        toParticipantName: settlement.to_participant_name,
        amount: settlement.amount,
        isPaid: settlement.is_paid === 1,
        paidAt: settlement.paid_at,
        eventStatus: settlement.event_status || 'active',
        receiptImage: settlement.receipt_image,
        notes: settlement.notes,
        createdAt: settlement.created_at,
        updatedAt: settlement.updated_at
      };
    } catch (error) {
      console.error('❌ Error getting settlement:', error);
      return null;
    }
  }

  // =====================================================
  // FUNCIÓN CENTRALIZADA DE RECÁLCULO DE LIQUIDACIONES
  // =====================================================
  async recalculateSettlementsForEvent(eventId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log(`🔄 Recalculando liquidaciones para evento: ${eventId}`);

      // 1. Obtener datos del evento
      const expenses = await this.getExpensesByEvent(eventId);
      const splits = await this.getSplitsByEvent(eventId); 
      const participants = await this.getEventParticipants(eventId);

      if (expenses.length === 0) {
        console.log('📝 No hay gastos, eliminando liquidaciones no pagadas');
        const unpaidRows = await this.db.getAllAsync(
          'SELECT id FROM settlements WHERE event_id = ? AND is_paid = 0', [eventId]
        ) as Array<{ id: string }>;
        await this.db.runAsync(
          'DELETE FROM settlements WHERE event_id = ? AND is_paid = 0',
          [eventId]
        );
        for (const r of unpaidRows) await this._recordDeletion('settlements', r.id);
        return;
      }

      // 2. Calcular balances usando la lógica centralizada
      const balances = this.calculateBalancesFromData(expenses, splits, participants);

      // 3. Consolidar balances de participantes secundarios en su primario
      //    Los secundarios no figuran como from/to en liquidaciones; su saldo lo asume el primario.
      const secondaryMap: Record<string, string> = {}; // secondaryId -> primaryId
      participants.forEach((p: any) => {
        if (p.parentParticipantId) {
          secondaryMap[p.id] = p.parentParticipantId;
        }
      });

      const consolidatedBalances = balances.filter((b: any) => !secondaryMap[b.participantId]);
      balances.forEach((b: any) => {
        const primaryId = secondaryMap[b.participantId];
        if (primaryId) {
          const primary = consolidatedBalances.find((cb: any) => cb.participantId === primaryId);
          if (primary) {
            primary.totalPaid += b.totalPaid;
            primary.totalOwed += b.totalOwed;
            primary.balance += b.balance;
          }
        }
      });
      
      // 4. Generar liquidaciones optimizadas (solo participantes primarios)
      const newSettlements = this.calculateOptimalSettlements(consolidatedBalances);

      // 5. Eliminar liquidaciones NO PAGADAS (mantener las pagadas)
      const unpaidToDelete = await this.db.getAllAsync(
        'SELECT id FROM settlements WHERE event_id = ? AND is_paid = 0', [eventId]
      ) as Array<{ id: string }>;
      await this.db.runAsync(
        'DELETE FROM settlements WHERE event_id = ? AND is_paid = 0',
        [eventId]
      );
      for (const r of unpaidToDelete) await this._recordDeletion('settlements', r.id);

      // 6. Crear nuevas liquidaciones
      const currentTime = new Date().toISOString();
      for (const settlement of newSettlements) {
        if (settlement.amount > 0.01) { // Solo crear si hay monto significativo
          const settlementId = generateId();
          await this.createSettlement({
            id: settlementId,
            eventId: eventId,
            fromParticipantId: settlement.fromParticipantId,
            fromParticipantName: settlement.fromParticipantName,
            toParticipantId: settlement.toParticipantId,
            toParticipantName: settlement.toParticipantName,
            amount: settlement.amount,
            isPaid: false,
            paidAt: null,
            createdAt: currentTime,
            updatedAt: currentTime
          });
        }
      }

      console.log(`✅ Liquidaciones recalculadas: ${newSettlements.length} nuevas liquidaciones`);

    } catch (error) {
      console.error('❌ Error recalculando liquidaciones:', error);
      throw error;
    }
  }

  // Función helper para calcular balances desde datos raw
  private calculateBalancesFromData(expenses: any[], splits: any[], participants: any[]): any[] {
    const balances: { [participantId: string]: any } = {};

    // Inicializar balances
    participants.forEach(p => {
      balances[p.id] = {
        participantId: p.id,
        participantName: p.name,
        totalPaid: 0,
        totalOwed: 0,
        balance: 0
      };
    });

    // Calcular lo que pagó cada uno (créditos)
    expenses.forEach(expense => {
      if (expense.payers && expense.payers.length > 0) {
        expense.payers.forEach((payer: any) => {
          if (balances[payer.participantId]) {
            balances[payer.participantId].totalPaid += payer.amount;
          }
        });
      } else {
        if (balances[expense.payerId]) {
          balances[expense.payerId].totalPaid += expense.amount;
        }
      }
    });

    // Calcular lo que debe cada uno (débitos) 
    splits.forEach(split => {
      if (balances[split.participantId]) {
        balances[split.participantId].totalOwed += split.amount;
      }
    });

    // Calcular balance final (positivo = debe dinero, negativo = le deben)
    Object.values(balances).forEach((balance: any) => {
      balance.balance = balance.totalOwed - balance.totalPaid;
    });

    return Object.values(balances);
  }

  // Función helper para generar liquidaciones optimizadas
  private calculateOptimalSettlements(balances: any[]): any[] {
    const debtors = balances.filter(b => b.balance > 0).sort((a, b) => b.balance - a.balance);
    const creditors = balances.filter(b => b.balance < 0).sort((a, b) => a.balance - b.balance);
    
    const settlements: any[] = [];
    let debtorIndex = 0;
    let creditorIndex = 0;

    while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
      const debtor = debtors[debtorIndex];
      const creditor = creditors[creditorIndex];
      
      const amount = Math.min(debtor.balance, Math.abs(creditor.balance));
      
      if (amount > 0.01) { // Solo crear si es significativo
        settlements.push({
          fromParticipantId: debtor.participantId,
          fromParticipantName: debtor.participantName,
          toParticipantId: creditor.participantId,
          toParticipantName: creditor.participantName,
          amount: Math.round(amount * 100) / 100
        });
      }

      debtor.balance -= amount;
      creditor.balance += amount;

      if (debtor.balance <= 0.01) debtorIndex++;
      if (creditor.balance >= -0.01) creditorIndex++;
    }

    return settlements;
  }

  async updateSettlementsEventStatus(eventId: string, newEventStatus: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        'UPDATE settlements SET event_status = ?, updated_at = ?, sync_status = ? WHERE event_id = ?',
        [newEventStatus, new Date().toISOString(), 'pending', eventId]
      );
      console.log(`✅ Updated settlements status to ${newEventStatus} for event ${eventId}`);
    } catch (error) {
      console.error('❌ Error updating settlements event status:', error);
      throw error;
    }
  }

  async resetSettlementsPayments(eventId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Resetear todos los pagos y comprobantes al pasar de archivado a activo
      await this.db.runAsync(
        `UPDATE settlements SET 
          is_paid = 0, 
          paid_at = NULL, 
          receipt_image = NULL, 
          notes = NULL,
          event_status = 'active',
          updated_at = ? 
        WHERE event_id = ?`,
        [new Date().toISOString(), eventId]
      );
      console.log(`✅ Reset all settlement payments for event ${eventId}`);
    } catch (error) {
      console.error('❌ Error resetting settlement payments:', error);
      throw error;
    }
  }

  async deleteSettlementsByEvent(eventId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const rows = await this.db.getAllAsync('SELECT id FROM settlements WHERE event_id = ?', [eventId]) as Array<{ id: string }>;
      await this.db.runAsync('DELETE FROM settlements WHERE event_id = ?', [eventId]);
      for (const r of rows) await this._recordDeletion('settlements', r.id);
      console.log('✅ Settlements deleted for event');
    } catch (error) {
      console.error('❌ Error deleting settlements:', error);
      throw error;
    }
  }

  async deleteSettlement(settlementId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync('DELETE FROM settlements WHERE id = ?', [settlementId]);
      await this._recordDeletion('settlements', settlementId);
      console.log('✅ Settlement deleted successfully');
    } catch (error) {
      console.error('❌ Error deleting settlement:', error);
      throw error;
    }
  }



  async updateSettlementParticipantNames(participantId: string, newName: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Update settlements where this participant is the sender (from)
      await this.db.runAsync(
        'UPDATE settlements SET from_participant_name = ?, updated_at = ? WHERE from_participant_id = ?',
        [newName, new Date().toISOString(), participantId]
      );

      // Update settlements where this participant is the receiver (to)
      await this.db.runAsync(
        'UPDATE settlements SET to_participant_name = ?, updated_at = ? WHERE to_participant_id = ?',
        [newName, new Date().toISOString(), participantId]
      );

      console.log(`✅ Settlement names updated for participant ${participantId}`);
    } catch (error) {
      console.error('❌ Error updating settlement names:', error);
      throw error;
    }
  }

  // Utility methods
  async clearAllData(includeVersions: boolean = false): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Obtener todas las tablas de datos (excluyendo solo system tables de SQLite)
      const tables = await this.db.getAllAsync(
        `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`
      );

      console.log('📋 Tables found in database:', tables.map((t: any) => t.name).join(', '));
      console.log(`🗑️ Clear mode: ${includeVersions ? 'Including app versions' : 'Preserving app versions'}`);

      // Borrar datos de cada tabla encontrada
      let clearedCount = 0;
      for (const table of tables as any[]) {
        const tableName = table.name;
        try {
          // Verificar si la tabla existe y es accesible
          const tableInfo = await this.db.getAllAsync(`PRAGMA table_info(${tableName})`);
          
          if (!tableInfo || tableInfo.length === 0) {
            console.warn(`⚠️ Table ${tableName} appears to not exist or be inaccessible, skipping...`);
            continue;
          }
          
          // Verificar si la tabla tiene datos antes de borrar
          const countResult = await this.db.getFirstAsync(
            `SELECT COUNT(*) as count FROM ${tableName}`
          ) as any;
          const recordCount = countResult?.count || 0;
          
          if (recordCount > 0) {
            // Manejar app_versions según el parámetro
            if (tableName === 'app_versions' && !includeVersions) {
              console.log(`ℹ️ Preserving app_versions table (${recordCount} records) - contains version history`);
            } else {
              // Intentar borrar con DELETE first
              try {
                await this.db.execAsync(`DELETE FROM ${tableName}`);
                console.log(`🗑️ Cleared table: ${tableName} (${recordCount} records deleted)`);
                clearedCount++;
              } catch (deleteError) {
                console.warn(`⚠️ DELETE failed for ${tableName}, trying alternative method:`, deleteError);
                try {
                  // Método alternativo
                  await this.db.execAsync(`DELETE FROM ${tableName}`);
                  await this.db.execAsync(`UPDATE sqlite_sequence SET seq = 0 WHERE name = '${tableName}'`);
                  console.log(`🗑️ Force cleared table: ${tableName}`);
                  clearedCount++;
                } catch (truncateError) {
                  console.error(`❌ Could not clear table ${tableName} with any method:`, truncateError);
                }
              }
            }
          } else {
            console.log(`ℹ️ Table ${tableName} was already empty`);
          }
        } catch (error) {
          console.warn(`⚠️ Could not access table ${tableName}:`, error);
        }
      }
      
      // Reiniciar secuencias de autoincremento
      try {
        await this.db.execAsync('DELETE FROM sqlite_sequence');
        console.log('🔄 Reset autoincrement sequences');
      } catch (error) {
        console.warn('⚠️ Could not reset sequences:', error);
      }
      
      // After clearing data, also drop problematic legacy tables that keep regenerating
      try {
        console.log('🗑️ Removing problematic legacy tables...');
        await this.db.execAsync('DROP TABLE IF EXISTS settlements_legacy');
        await this.db.execAsync('DROP TABLE IF EXISTS document_views'); 
        await this.db.execAsync('DROP TABLE IF EXISTS expense_splits');
        await this.db.execAsync('DROP TABLE IF EXISTS participant_inclusion_rules');
        console.log('✅ Problematic legacy tables removed');
      } catch (error) {
        console.warn('⚠️ Could not remove legacy tables:', error);
      }

      console.log(`✅ All data cleared successfully. ${clearedCount} tables processed.`);
    } catch (error) {
      console.error('❌ Error clearing data:', error);
      throw error;
    }
  }

  async resetDatabase(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.dropAndRecreateDatabase();
      console.log('✅ Database reset successfully');
    } catch (error) {
      console.error('❌ Error resetting database:', error);
      throw error;
    }
  }

  async nukeDatabase(): Promise<void> {
    try {
      console.log('💥 Nuking database - complete destruction and recreation...');
      
      // Close current database connection properly
      if (this.db) {
        try {
          // Close any pending statements/transactions first
          await this.db.execAsync('PRAGMA optimize');
          await this.db.closeAsync();
        } catch (closeError) {
          console.warn('⚠️ Warning during database close:', closeError);
        }
        this.db = null;
      }

      // Wait a bit to ensure file handles are released
      await new Promise(resolve => setTimeout(resolve, 100));

      // Delete the entire database file
      const dbPath = `${FileSystem.documentDirectory}SQLite/splitsmart.db`;
      
      try {
        const fileInfo = await FileSystem.getInfoAsync(dbPath);
        if (fileInfo.exists) {
          await FileSystem.deleteAsync(dbPath);
          console.log('💥 Database file deleted');
        }
      } catch (deleteError) {
        console.warn('⚠️ Could not delete database file:', deleteError);
      }

      // Wait a bit more to ensure file system operations complete
      await new Promise(resolve => setTimeout(resolve, 200));

      // Recreate from scratch
      console.log('🔄 Recreating database from scratch...');
      await this.init();
      
      console.log('✅ Database nuked and recreated successfully');
    } catch (error) {
      console.error('❌ Error nuking database:', error);
      // Try to reinitialize even if there was an error
      try {
        await this.init();
      } catch (reinitError) {
        console.error('❌ Failed to reinitialize after error:', reinitError);
      }
      throw error;
    }
  }

  async exportData(): Promise<string> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log('📦 Starting complete data export...');
      
      const [
        events, 
        participants, 
        expenses, 
        settlements,
        splits
      ] = await Promise.all([
        this.getEvents(),
        this.getParticipants(),
        this.getAllExpenses(),
        this.getAllSettlements(),
        this.getAllSplits()
      ]);

      // Obtener usuarios (crear función si no existe)
      const users = await this.getAllUsers();

      // Obtener pagos desde settlements (para compatibilidad con versiones anteriores)
      const payments = settlements.filter(s => s.isPaid);
      const eventParticipants = await this.getAllEventParticipants();
      
      // Obtener consolidations si existen
      let consolidations: any[] = [];
      try {
        consolidations = await this.getAllConsolidations();
      } catch (error) {
        console.warn('⚠️ No consolidations table found, skipping:', error);
      }

      // Calculate statistics
      const totalAmount = expenses.reduce((sum, expense) => sum + expense.amount, 0);
      
      const exportData = {
        version: '2.0',
        exportDate: new Date().toISOString(),
        appVersion: '1.9.0',
        metadata: {
          exportedBy: 'SplitSmart',
          version: '2.0',
          exportDate: new Date().toISOString(),
          appVersion: '1.9.0'
        },
        data: {
          // Main entities
          users,
          events,
          participants,
          expenses,
          
          // Settlement system (unified)
          settlements,
          consolidations,
          
          // Legacy format para compatibilidad
          payments,
          
          // Relationships
          event_participants: eventParticipants,
          splits,
        },
        statistics: {
          totalEvents: events.length,
          totalParticipants: participants.length,
          totalExpenses: expenses.length,
          totalSettlements: settlements.length,
          totalConsolidations: consolidations.length,
          totalPayments: payments.length,
          totalAmount: totalAmount,
          friendsCount: participants.filter(p => p.participantType === 'friend').length,
          activeEvents: events.filter(e => e.status === 'active' && !e.isLocked).length,
          lockedEvents: events.filter(e => e.isLocked).length,
          closedEvents: events.filter(e => e.status === 'archived' || e.status === 'closed').length
        },
        integrity: {
          recordCounts: {
            users: users.length,
            events: events.length,
            participants: participants.length,
            expenses: expenses.length,
            settlements: settlements.length,
            consolidations: consolidations.length,
            payments: payments.length,
            event_participants: eventParticipants.length,
            splits: splits.length
          }
        },
        notes: {
          imageExclusion: 'Images (avatars, receipts) are not included in this export for privacy and file size reasons',
          dataIntegrity: 'All relational data and foreign keys are preserved for complete restoration'
        }
      };

      console.log('✅ Export completed successfully');
      console.log('📊 Export statistics:', exportData.statistics);
      return JSON.stringify(exportData, null, 2);
    } catch (error) {
      console.error('❌ Export data error:', error);
      throw error;
    }
  }

  private async getAllExpenses(): Promise<Expense[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync('SELECT * FROM expenses WHERE is_active = 1');

      // Hidratar campo payers desde expense_payers
      const payersResult = await this.db.getAllAsync(
        `SELECT ep.expense_id, ep.participant_id, ep.amount, COALESCE(NULLIF(p.nickname, ''), p.name) as participant_name
         FROM expense_payers ep
         JOIN participants p ON ep.participant_id = p.id`
      ) as any[];
      const payersMap = new Map<string, { participantId: string; participantName: string; amount: number }[]>();
      for (const row of payersResult) {
        const list = payersMap.get(row.expense_id) || [];
        list.push({ participantId: row.participant_id, participantName: row.participant_name, amount: row.amount });
        payersMap.set(row.expense_id, list);
      }

      return result.map((row: any) => ({
        id: row.id,
        eventId: row.event_id,
        description: row.description,
        amount: row.amount,
        currency: row.currency,
        originalAmount: row.original_amount ?? undefined,
        conversionRate: row.conversion_rate ?? 1,
        date: row.date,
        category: row.category,
        payerId: row.payer_id,
        receiptImage: row.receipt_image,
        isActive: row.is_active === 1,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        payers: payersMap.get(row.id) || undefined
      }));
    } catch (error) {
      console.error('❌ Error getting all expenses:', error);
      throw error;
    }
  }

  private async getAllPayments(): Promise<Payment[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Los pagos ahora se manejan como settlements con is_paid = 1
      const result = await this.db.getAllAsync('SELECT * FROM settlements WHERE is_paid = 1');
      return result.map((row: any) => ({
        id: row.id,
        eventId: row.event_id,
        fromParticipantId: row.from_id,
        toParticipantId: row.to_id,
        amount: row.amount,
        date: row.paidAt, // Use paidAt as date
        notes: '', // No notes field in settlements
        receiptImage: row.receipt_image,
        isConfirmed: true, // If isPaid is true, it's confirmed
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));
    } catch (error) {
      console.error('❌ Error getting all payments:', error);
      throw error;
    }
  }

  private async getAllTransactions(): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync('SELECT * FROM transactions');
      return result.map((row: any) => ({
        id: row.id,
        eventId: row.event_id,
        fromParticipantId: row.from_participant_id,
        fromParticipantName: row.from_participant_name,
        toParticipantId: row.to_participant_id,
        toParticipantName: row.to_participant_name,
        amount: row.amount,
        type: row.type,
        status: row.status,
        date: row.date,
        notes: row.notes,
        receiptImage: row.receipt_image,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        confirmedAt: row.confirmed_at
      }));
    } catch (error) {
      console.error('❌ Error getting all transactions:', error);
      throw error;
    }
  }

  private async getAllUsers(): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync('SELECT * FROM users');
      return result.map((row: any) => ({
        id: row.id,
        username: row.username,
        email: row.email,
        name: row.name,
        phone: row.phone,
        alias_cbu: row.alias_cbu,
        preferred_currency: row.preferred_currency,
        skip_password: row.skip_password === 1,
        notifications_expense_added: row.notifications_expense_added === 1,
        notifications_payment_received: row.notifications_payment_received === 1,
        notifications_event_updated: row.notifications_event_updated === 1,
        notifications_weekly_report: row.notifications_weekly_report === 1,
        privacy_share_email: row.privacy_share_email === 1,
        privacy_share_phone: row.privacy_share_phone === 1,
        privacy_allow_invitations: row.privacy_allow_invitations === 1,
        created_at: row.created_at,
        updated_at: row.updated_at
        // Note: password and avatar are excluded for security and privacy
      }));
    } catch (error) {
      console.error('❌ Error getting all users:', error);
      throw error;
    }
  }

  private async getAllConsolidations(): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Get consolidations from consolidation_assignments table
      const result = await this.db.getAllAsync(
        'SELECT * FROM consolidation_assignments ORDER BY event_id, created_at'
      );
      return result.map((row: any) => ({
        id: row.id,
        event_id: row.event_id,
        payer_id: row.payer_id,
        payer_name: row.payer_name,
        debtor_id: row.debtor_id,
        debtor_name: row.debtor_name,
        created_at: row.created_at,
        updated_at: row.updated_at
      }));
    } catch (error) {
      console.error('❌ Error getting consolidations (table may not exist):', error);
      return []; // Return empty array if table doesn't exist
    }
  }

  private async getAllEventParticipants(): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync('SELECT * FROM event_participants');
      return result.map((row: any) => ({
        id: row.id,
        event_id: row.event_id,
        participant_id: row.participant_id,
        role: row.role,
        balance: row.balance,
        joined_at: row.joined_at,
        parent_participant_id: row.parent_participant_id || null
      }));
    } catch (error) {
      console.error('❌ Error getting all event participants:', error);
      throw error;
    }
  }

  private async getAllSplits(): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync('SELECT * FROM splits');
      return result.map((row: any) => ({
        id: row.id,
        expense_id: row.expense_id,
        participant_id: row.participant_id,
        amount: row.amount,
        percentage: row.percentage,
        type: row.type,
        is_paid: row.is_paid === 1,
        created_at: row.created_at,
        updated_at: row.updated_at
      }));
    } catch (error) {
      console.error('❌ Error getting all splits:', error);
      throw error;
    }
  }

  private async getAllSettlements(): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const result = await this.db.getAllAsync('SELECT * FROM settlements');
      return result.map((row: any) => ({
        id: row.id,
        event_id: row.event_id,
        from_participant_id: row.from_participant_id,
        from_participant_name: row.from_participant_name,
        to_participant_id: row.to_participant_id,
        to_participant_name: row.to_participant_name,
        amount: row.amount,
        is_paid: row.is_paid,
        paid_at: row.paid_at,
        event_status: row.event_status,
        receipt_image: row.receipt_image,
        notes: row.notes,
        created_at: row.created_at,
        updated_at: row.updated_at
      }));
    } catch (error) {
      console.error('❌ Error getting all settlements:', error);
      throw error;
    }
  }

  async updateExpense(expenseId: string, expense: Partial<Expense>, splits?: Split[]): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const updates: string[] = [];
      const values: any[] = [];

      if (expense.description !== undefined) {
        updates.push('description = ?');
        values.push(expense.description);
      }
      if (expense.amount !== undefined) {
        updates.push('amount = ?');
        values.push(expense.amount);
      }
      if (expense.date !== undefined) {
        updates.push('date = ?');
        values.push(expense.date);
      }
      if (expense.category !== undefined) {
        updates.push('category = ?');
        values.push(expense.category);
      }
      if (expense.payerId !== undefined) {
        updates.push('payer_id = ?');
        values.push(expense.payerId);
      }
      if (expense.currency !== undefined) {
        updates.push('currency = ?');
        values.push(expense.currency);
      }
      if (expense.receiptImage !== undefined) {
        updates.push('receipt_image = ?');
        values.push(expense.receiptImage);
      }
      if (expense.originalAmount !== undefined) {
        updates.push('original_amount = ?');
        values.push(expense.originalAmount);
      }
      if (expense.conversionRate !== undefined) {
        updates.push('conversion_rate = ?');
        values.push(expense.conversionRate);
      }

      updates.push('updated_at = ?');
      values.push(new Date().toISOString());
      // Marcar como pendiente para que el push lo suba a Supabase y el pull no
      // lo revierta (INSERT OR REPLACE respeta sync_status='pending').
      updates.push("sync_status = 'pending'");
      values.push(expenseId);

      if (updates.length > 0) {
        await this.db.runAsync(
          `UPDATE expenses SET ${updates.join(', ')} WHERE id = ?`,
          values
        );
      }

      // Update splits if provided
      if (splits && splits.length > 0) {
        // Delete old splits
        await this.db.runAsync('DELETE FROM splits WHERE expense_id = ?', [expenseId]);
        
        // Insert new splits
        for (const split of splits) {
          await this.db.runAsync(
            `INSERT OR REPLACE INTO splits (id, expense_id, participant_id, amount, percentage, type, is_paid, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              split.id,
              expenseId,
              split.participantId,
              split.amount,
              split.percentage || null,
              split.type || 'equal',
              split.isPaid ? 1 : 0,
              split.createdAt || new Date().toISOString(),
              split.updatedAt || new Date().toISOString()
            ]
          );
        }
      }

      // Update expense_payers if payers field is provided (even empty array clears existing payers)
      if (expense.payers !== undefined) {
        await this.db.runAsync('DELETE FROM expense_payers WHERE expense_id = ?', [expenseId]);
        if (expense.payers.length > 0) {
          const now = new Date().toISOString();
          for (const payer of expense.payers) {
            const payerRowId = `ep_${expenseId}_${payer.participantId}`;
            await this.db.runAsync(
              'INSERT INTO expense_payers (id, expense_id, participant_id, amount, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
              [payerRowId, expenseId, payer.participantId, payer.amount, now, now]
            );
          }
        }
      }

      // 🔄 OBTENER EVENT_ID Y RECALCULAR LIQUIDACIONES
      const expenseData = await this.db.getFirstAsync('SELECT event_id FROM expenses WHERE id = ?', [expenseId]) as any;
      if (expenseData?.event_id) {
        await this.recalculateSettlementsForEvent(expenseData.event_id);
      }

      console.log('✅ Expense updated successfully');
    } catch (error) {
      console.error('❌ Error updating expense:', error);
      throw error;
    }
  }

  async deleteExpense(expenseId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // 🔄 OBTENER EVENT_ID ANTES DE BORRAR
      const expenseData = await this.db.getFirstAsync('SELECT event_id FROM expenses WHERE id = ?', [expenseId]) as any;
      const splitRows = await this.db.getAllAsync('SELECT id FROM splits WHERE expense_id = ?', [expenseId]) as Array<{ id: string }>;

      // First delete all splits related to this expense
      await this.db.runAsync('DELETE FROM splits WHERE expense_id = ?', [expenseId]);
      
      // Then delete the expense itself
      await this.db.runAsync('DELETE FROM expenses WHERE id = ?', [expenseId]);

      for (const r of splitRows) await this._recordDeletion('splits', r.id);
      await this._recordDeletion('expenses', expenseId);
      
      // 🔄 RECALCULAR LIQUIDACIONES DESPUÉS DE BORRAR
      if (expenseData?.event_id) {
        await this.recalculateSettlementsForEvent(expenseData.event_id);
      }
      
      console.log('✅ Expense deleted successfully');
    } catch (error) {
      console.error('❌ Error deleting expense:', error);
      throw error;
    }
  }

  async removeParticipantFromEvent(eventId: string, participantId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Eliminar primero todos los participantes secundarios vinculados a este primario en el evento
      const secondaryParticipants = await this.db.getAllAsync(
        `SELECT participant_id FROM event_participants 
         WHERE event_id = ? AND parent_participant_id = ?`,
        [eventId, participantId]
      ) as Array<{ participant_id: string }>;

      for (const secondary of secondaryParticipants) {
        console.log(`🗑️ Removing secondary participant ${secondary.participant_id} linked to primary ${participantId}`);
        await this.removeParticipantFromEvent(eventId, secondary.participant_id);
      }

      // Check if participant has paid any expenses in THIS EVENT specifically
      const expenseCount = await this.db.getFirstAsync(
        'SELECT COUNT(*) as count FROM expenses WHERE payer_id = ? AND event_id = ?',
        [participantId, eventId]
      ) as { count: number };

      if (expenseCount.count > 0) {
        throw new Error('No se puede eliminar un participante que ha pagado gastos en este evento. Primero cambia el pagador de esos gastos.');
      }

      // If participant is only in splits (not a payer), we can remove them and recalculate splits
      const splitCount = await this.db.getFirstAsync(
        `SELECT COUNT(*) as count FROM splits s 
         INNER JOIN expenses e ON s.expense_id = e.id 
         WHERE s.participant_id = ? AND e.event_id = ?`,
        [participantId, eventId]
      ) as { count: number };

      if (splitCount.count > 0) {
        // Get all expenses in THIS EVENT where this participant has splits
        const expensesWithSplits = await this.db.getAllAsync(
          `SELECT DISTINCT e.id, e.amount, e.event_id 
           FROM expenses e 
           INNER JOIN splits s ON e.id = s.expense_id 
           WHERE s.participant_id = ? AND e.event_id = ?`,
          [participantId, eventId]
        ) as Array<{ id: string; amount: number; event_id: string }>;

        // Remove participant's splits only for this event
        const splitsToDelete = await this.db.getAllAsync(
          `SELECT s.id FROM splits s
           WHERE s.participant_id = ?
           AND s.expense_id IN (SELECT id FROM expenses WHERE event_id = ?)`,
          [participantId, eventId]
        ) as Array<{ id: string }>;
        await this.db.runAsync(
          `DELETE FROM splits 
           WHERE participant_id = ? 
           AND expense_id IN (SELECT id FROM expenses WHERE event_id = ?)`,
          [participantId, eventId]
        );
        for (const s of splitsToDelete) await this._recordDeletion('splits', s.id);

        // Recalculate splits for each affected expense
        for (const expense of expensesWithSplits) {
          // Get remaining splits for this expense
          const remainingSplits = await this.db.getAllAsync(
            'SELECT * FROM splits WHERE expense_id = ?',
            [expense.id]
          ) as Array<any>;

          if (remainingSplits.length > 0) {
            // Recalculate equal division
            const amountPerPerson = expense.amount / remainingSplits.length;
            
            for (const split of remainingSplits) {
              await this.db.runAsync(
                "UPDATE splits SET amount = ?, percentage = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?",
                [amountPerPerson, (100 / remainingSplits.length), new Date().toISOString(), split.id]
              );
            }
          }
        }
      }

      // Eliminar filas de expense_payers del participante en gastos de este evento
      const payersToDelete = await this.db.getAllAsync(
        `SELECT id FROM expense_payers WHERE participant_id = ? AND expense_id IN (SELECT id FROM expenses WHERE event_id = ?)`,
        [participantId, eventId]
      ) as Array<{ id: string }>;
      await this.db.runAsync(
        `DELETE FROM expense_payers WHERE participant_id = ? AND expense_id IN (SELECT id FROM expenses WHERE event_id = ?)`,
        [participantId, eventId]
      );
      for (const ep of payersToDelete) await this._recordDeletion('expense_payers', ep.id);

      // Eliminar liquidaciones que referencian a este participante en el evento.
      // En Supabase settlements.from/to_participant_id → participants es RESTRICT:
      // sin borrar estas filas primero, el borrado del participante en la nube
      // fallaría y el tombstone quedaría atascado (el cambio no se refleja).
      const settlementsToDelete = await this.db.getAllAsync(
        `SELECT id FROM settlements WHERE event_id = ? AND (from_participant_id = ? OR to_participant_id = ?)`,
        [eventId, participantId, participantId]
      ) as Array<{ id: string }>;
      if (settlementsToDelete.length > 0) {
        await this.db.runAsync(
          `DELETE FROM settlements WHERE event_id = ? AND (from_participant_id = ? OR to_participant_id = ?)`,
          [eventId, participantId, participantId]
        );
        for (const s of settlementsToDelete) await this._recordDeletion('settlements', s.id);
      }

      // Remove participant from event
      const epRow = await this.db.getFirstAsync(
        'SELECT id FROM event_participants WHERE event_id = ? AND participant_id = ?',
        [eventId, participantId]
      ) as { id: string } | null;
      await this.db.runAsync(
        'DELETE FROM event_participants WHERE event_id = ? AND participant_id = ?',
        [eventId, participantId]
      );
      if (epRow?.id) await this._recordDeletion('event_participants', epRow.id);

      // Delete participant only if not in other events AND is not a permanent friend
      const otherEvents = await this.db.getFirstAsync(
        'SELECT COUNT(*) as count FROM event_participants WHERE participant_id = ?',
        [participantId]
      ) as { count: number };

      if (otherEvents.count === 0) {
        const participantRow = await this.db.getFirstAsync(
          'SELECT participant_type FROM participants WHERE id = ?',
          [participantId]
        ) as { participant_type: string } | null;

        if (participantRow && participantRow.participant_type !== 'friend') {
          await this.db.runAsync('DELETE FROM participants WHERE id = ?', [participantId]);
          await this._recordDeletion('participants', participantId);
        }
      }

      console.log('✅ Participant removed successfully');
    } catch (error) {
      console.error('❌ Error removing participant:', error);
      throw error;
    }
  }

  async addParticipantToAllExpenses(eventId: string, participantId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Get all expenses for this event
      const expenses = await this.db.getAllAsync(
        'SELECT * FROM expenses WHERE event_id = ?',
        [eventId]
      ) as Array<any>;

      for (const expense of expenses) {
        // Get current splits for this expense
        const currentSplits = await this.db.getAllAsync(
          'SELECT * FROM splits WHERE expense_id = ?',
          [expense.id]
        ) as Array<any>;

        // Check if participant is already in splits
        const existingSplit = currentSplits.find(s => s.participant_id === participantId);
        if (existingSplit) {
          console.log(`Participant already in expense ${expense.id}, skipping`);
          continue;
        }

        // Calculate new split amount with the new participant
        const newParticipantCount = currentSplits.length + 1;
        const amountPerPerson = expense.amount / newParticipantCount;
        const percentagePerPerson = 100 / newParticipantCount;

        // Update existing splits with new amounts
        for (const split of currentSplits) {
          await this.db.runAsync(
            "UPDATE splits SET amount = ?, percentage = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?",
            [amountPerPerson, percentagePerPerson, new Date().toISOString(), split.id]
          );
        }

        // Add new split for the new participant
        const newSplitId = deterministicId(`${expense.id}_${participantId}`);
        await this.db.runAsync(
          `INSERT INTO splits (id, expense_id, participant_id, amount, percentage, type, is_paid, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newSplitId,
            expense.id,
            participantId,
            amountPerPerson,
            percentagePerPerson,
            'equal',
            0,
            new Date().toISOString(),
            new Date().toISOString()
          ]
        );
      }

      console.log('✅ Participant added to all expenses successfully');
    } catch (error) {
      console.error('❌ Error adding participant to expenses:', error);
      throw error;
    }
  }

  /**
   * Crea un participante secundario (representado por primaryParticipantId) en un evento.
   * El secundario se agrega a la tabla participants como 'temporary' y a event_participants
   * con parent_participant_id apuntando al primario. También se suma a todos los gastos.
   */
  async addSecondaryParticipant(eventId: string, primaryParticipantId: string, name: string): Promise<string> {
    if (!this.db) throw new Error('Database not initialized');

    const secondaryId = generateId();
    const now = new Date().toISOString();

    try {
      // Verificar que no exista otro participante con el mismo nombre en este evento
      const duplicate = await this.db.getFirstAsync(
        `SELECT ep.id FROM event_participants ep
         JOIN participants p ON ep.participant_id = p.id
         WHERE ep.event_id = ? AND LOWER(p.name) = LOWER(?)`,
        [eventId, name]
      );
      if (duplicate) {
        throw new Error(`Ya existe un participante llamado "${name}" en este evento`);
      }

      // Crear en tabla participants
      await this.db.runAsync(
        `INSERT INTO participants (id, name, email, phone, alias_cbu, avatar, is_active, participant_type, created_at, updated_at)
         VALUES (?, ?, NULL, NULL, NULL, NULL, 1, 'temporary', ?, ?)`,
        [secondaryId, name, now, now]
      );

      // Vincular al evento con referencia al primario
      const epId = generateId();
      await this.db.runAsync(
        `INSERT INTO event_participants (id, event_id, participant_id, role, balance, joined_at, parent_participant_id)
         VALUES (?, ?, ?, 'member', 0, ?, ?)`,
        [epId, eventId, secondaryId, now, primaryParticipantId]
      );

      // Agregar a todos los gastos del evento (igual que un participante normal)
      await this.addParticipantToAllExpenses(eventId, secondaryId);

      console.log(`✅ Secondary participant created: ${name} (${secondaryId}) under ${primaryParticipantId}`);
      return secondaryId;
    } catch (error) {
      console.error('❌ Error adding secondary participant:', error);
      throw error;
    }
  }

  /**
   * Elimina un participante secundario de un evento.
   * Elimina sus splits (redistribuye), lo quita del event_participants y borra el registro de participants.
   */
  async removeSecondaryParticipant(eventId: string, secondaryParticipantId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Reutilizar la lógica de removeParticipantFromEvent (que ya maneja splits y redistribución)
      await this.removeParticipantFromEvent(eventId, secondaryParticipantId);
      console.log(`✅ Secondary participant removed: ${secondaryParticipantId}`);
    } catch (error) {
      console.error('❌ Error removing secondary participant:', error);
      throw error;
    }
  }


  async getUserProfile(userId: string): Promise<any | null> {
    if (!this.db) throw new Error('Database not initialized');
    
    try {
      console.log('👤 Getting user profile for ID:', userId);
      const user = await this.db.getFirstAsync(
        'SELECT * FROM users WHERE id = ?',
        [userId]
      ) as any;
      
      if (user) {
        console.log('💾 Profile found - notifications_payment_received:', user.notifications_payment_received);
      } else {
        console.log('⚠️ No profile found for user ID:', userId);
      }
      
      return user || null;
    } catch (error) {
      console.error('❌ Error getting user profile:', error);
      return null;
    }
  }

  async linkUserToSupabase(localUserId: string, supabaseId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');
    await this.db.runAsync(
      `UPDATE users SET supabase_user_id = ?, sync_status = 'pending', updated_at = ? WHERE id = ?`,
      [supabaseId, new Date().toISOString(), localUserId]
    );
    console.log(`✅ User ${localUserId} linked to Supabase ID ${supabaseId}`);
  }

  async getUserBySupabaseId(supabaseId: string): Promise<any | null> {
    if (!this.db) throw new Error('Database not initialized');
    try {
      const user = await this.db.getFirstAsync(
        'SELECT * FROM users WHERE supabase_user_id = ?',
        [supabaseId]
      );
      return user || null;
    } catch (error) {
      console.error('❌ Error getting user by Supabase ID:', error);
      return null;
    }
  }

  async getUserByCredential(credential: string): Promise<any | null> {
    if (!this.db) throw new Error('Database not initialized');
    
    try {
      const user = await this.db.getFirstAsync(
        'SELECT * FROM users WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)',
        [credential, credential]
      );
      return user || null;
    } catch (error) {
      console.error('❌ Error getting user by credential:', error);
      return null;
    }
  }

  async createUser(user: {
    id: string;
    username: string;
    email: string;
    password: string;
    name: string;
    phone?: string;
    alias_cbu?: string;
    skipPassword?: boolean;
    autoLogin?: boolean;
  }): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const storedPassword = user.password && !isHashed(user.password)
        ? await hashPassword(user.password)
        : user.password;
      await this.db.runAsync(
        `INSERT INTO users (id, username, email, password, name, phone, alias_cbu, skip_password, auto_login, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user.id,
          user.username,
          user.email,
          storedPassword,
          user.name,
          user.phone || null,
          user.alias_cbu || null,
          user.skipPassword ? 1 : 0,
          user.autoLogin ? 1 : 0,
          new Date().toISOString(),
          new Date().toISOString()
        ]
      );
      console.log('✅ User created successfully');
    } catch (error) {
      console.error('❌ Error creating user:', error);
      throw error;
    }
  }

  async updateUserProfile(userId: string, updates: {
    name?: string;
    email?: string;
    phone?: string;
    alias_cbu?: string;
    preferred_currency?: string;
    skipPassword?: boolean;
    autoLogin?: boolean;
    chatModeAdvanced?: boolean;
    biometricEnabled?: boolean;
    avatar?: string | null;
    auto_logout?: string;
    username?: string;
  }): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const fields: string[] = [];
      const values: any[] = [];

      if (updates.name !== undefined) {
        fields.push('name = ?');
        values.push(updates.name);
      }
      if (updates.email !== undefined) {
        fields.push('email = ?');
        values.push(updates.email);
      }
      if (updates.phone !== undefined) {
        fields.push('phone = ?');
        values.push(updates.phone);
      }
      if (updates.alias_cbu !== undefined) {
        fields.push('alias_cbu = ?');
        values.push(updates.alias_cbu);
      }
      if (updates.preferred_currency !== undefined) {
        fields.push('preferred_currency = ?');
        values.push(updates.preferred_currency);
      }
      if (updates.skipPassword !== undefined) {
        fields.push('skip_password = ?');
        values.push(updates.skipPassword ? 1 : 0);
      }
      if (updates.autoLogin !== undefined) {
        fields.push('auto_login = ?');
        values.push(updates.autoLogin ? 1 : 0);
      }
      if (updates.chatModeAdvanced !== undefined) {
        fields.push('chat_mode_advanced = ?');
        values.push(updates.chatModeAdvanced ? 1 : 0);
      }
      if (updates.biometricEnabled !== undefined) {
        fields.push('biometric_enabled = ?');
        values.push(updates.biometricEnabled ? 1 : 0);
      }
      if (updates.avatar !== undefined) {
        fields.push('avatar = ?');
        values.push(updates.avatar || null);
      }
      if (updates.auto_logout !== undefined) {
        fields.push('auto_logout = ?');
        values.push(updates.auto_logout);
      }
      if (updates.username !== undefined) {
        fields.push('username = ?');
        values.push(updates.username);
      }
      if ((updates as any).supabaseUserId !== undefined) {
        fields.push('supabase_user_id = ?');
        values.push((updates as any).supabaseUserId || null);
      }

      fields.push('updated_at = ?');
      values.push(new Date().toISOString());
      values.push(userId);

      await this.db.runAsync(
        `UPDATE users SET ${fields.join(', ')} WHERE id = ?`,
        values
      );

      // Sync name/email/phone/alias_cbu/avatar to linked participant (if exists)
      const hasPersonalData = updates.name !== undefined || updates.email !== undefined ||
        updates.phone !== undefined || updates.alias_cbu !== undefined || updates.avatar !== undefined;
      if (hasPersonalData) {
        try {
          const linkedParticipant = await this.getParticipantByUserId(userId);
          if (linkedParticipant) {
            const participantUpdates: Partial<Participant> = {};
            if (updates.name !== undefined) participantUpdates.name = updates.name;
            if (updates.email !== undefined) participantUpdates.email = updates.email;
            if (updates.phone !== undefined) participantUpdates.phone = updates.phone;
            if (updates.alias_cbu !== undefined) participantUpdates.alias_cbu = updates.alias_cbu;
            if (updates.avatar !== undefined) participantUpdates.avatar = updates.avatar ?? undefined;
            await this.updateParticipant(linkedParticipant.id, participantUpdates);
            console.log('✅ Synced profile data to linked participant');
          }
        } catch (syncError) {
          // Non-fatal: log but don't throw
          console.warn('⚠️ Could not sync profile to participant:', syncError);
        }
      }

      console.log('✅ User profile updated successfully');
    } catch (error) {
      console.error('❌ Error updating user profile:', error);
      throw error;
    }
  }

  // ===== USER PREFERENCES (key-value) =====

  async getUserPreference(userId: string, key: string): Promise<string | null> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const row = await this.db.getFirstAsync(
        'SELECT value FROM user_preferences WHERE user_id = ? AND key = ?',
        [userId, key]
      ) as any;
      return row ? row.value : null;
    } catch (error) {
      console.error('❌ Error getting user preference:', error);
      return null;
    }
  }

  async setUserPreference(userId: string, key: string, value: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const id = `pref_${userId}_${key}`;
      await this.db.runAsync(
        `INSERT OR REPLACE INTO user_preferences (id, user_id, key, value, updated_at) VALUES (?, ?, ?, ?, ?)`,
        [id, userId, key, value, new Date().toISOString()]
      );
    } catch (error) {
      console.error('❌ Error setting user preference:', error);
    }
  }

  async toggleAutoLogin(userId: string, autoLogin: boolean): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log(`🔧 Attempting to toggle auto-login for user ${userId} to ${autoLogin}`);
      
      const result = await this.db.runAsync(
        'UPDATE users SET auto_login = ?, updated_at = ? WHERE id = ?',
        [autoLogin ? 1 : 0, new Date().toISOString(), userId]
      );
      
      console.log(`📊 Update result:`, result);
      console.log(`📊 Rows affected: ${result.changes}`);
      
      // Verificar que el cambio se aplicó correctamente
      const updatedUser = await this.db.getFirstAsync(
        'SELECT auto_login FROM users WHERE id = ?',
        [userId]
      ) as any;
      
      console.log(`✅ Verified auto_login in DB after update: ${updatedUser?.auto_login} (expected: ${autoLogin ? 1 : 0})`);
      
      if (result.changes === 0) {
        throw new Error(`No user found with ID: ${userId}`);
      }
      
      console.log(`✅ Auto-login ${autoLogin ? 'enabled' : 'disabled'} for user ${userId}`);
    } catch (error) {
      console.error('❌ Error toggling auto-login:', error);
      throw error;
    }
  }

  async updateLastLogin(userId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const now = new Date().toISOString();
      console.log(`📅 Updating last_login for user ${userId} to ${now}`);
      
      const result = await this.db.runAsync(
        'UPDATE users SET last_login = ?, updated_at = ? WHERE id = ?',
        [now, now, userId]
      );
      
      console.log(`📊 Last login update result: ${result.changes} rows affected`);
      
      if (result.changes === 0) {
        throw new Error(`No user found with ID: ${userId}`);
      }
      
      console.log(`✅ Last login updated for user ${userId}`);
    } catch (error) {
      console.error('❌ Error updating last login:', error);
      throw error;
    }
  }

  // Método público para obtener todos los usuarios con sus propiedades de login
  async getAllUsersWithLoginInfo(): Promise<any[]> {
    if (!this.db) throw new Error('Database not initialized');
    
    try {
      const users = await this.db.getAllAsync(
        'SELECT id, username, skip_password, auto_login, last_login, biometric_enabled FROM users'
      );
      return users || [];
    } catch (error) {
      console.error('❌ Error getting users with login info:', error);
      throw error;
    }
  }

  // Método público para obtener usuario completo por ID
  async getUserById(userId: string): Promise<any | null> {
    if (!this.db) throw new Error('Database not initialized');
    
    try {
      const user = await this.db.getFirstAsync(
        'SELECT * FROM users WHERE id = ?',
        [userId]
      );
      return user || null;
    } catch (error) {
      console.error('❌ Error getting user by ID:', error);
      throw error;
    }
  }

  async forceUpdateDemoUser(userId: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      // Verify database is writable first
      await this.db.execAsync('SELECT 1');
      
      await this.db.runAsync(
        'UPDATE users SET skip_password = 1, updated_at = ? WHERE id = ?',
        [new Date().toISOString(), userId]
      );

      console.log('✅ Demo user skip_password forced to 1');
    } catch (error: any) {
      console.error('❌ Error forcing demo user update:', error);
      
      // If it's a readonly error, try to reinitialize database
      if (error?.message && error.message.includes('readonly')) {
        console.warn('⚠️ Database is readonly, attempting to reinitialize...');
        try {
          await this.init();
          // Retry the update after reinitializing
          await this.db.runAsync(
            'UPDATE users SET skip_password = 1, updated_at = ? WHERE id = ?',
            [new Date().toISOString(), userId]
          );
          console.log('✅ Demo user skip_password updated after reinit');
        } catch (retryError) {
          console.error('❌ Failed to update even after reinit:', retryError);
          throw retryError;
        }
      } else {
        throw error;
      }
    }
  }

  async verifyUserPassword(userId: string, password: string): Promise<boolean> {
    if (!this.db) throw new Error('Database not initialized');
    try {
      const user = await this.db.getFirstAsync(
        'SELECT password FROM users WHERE id = ?',
        [userId]
      ) as { password: string } | null;
      const { ok, needsRehash } = await checkStoredPassword(password, user?.password);
      if (ok && needsRehash) {
        // Migración transparente: texto plano (o hash viejo) → hash actual
        await this.db.runAsync('UPDATE users SET password = ? WHERE id = ?', [await hashPassword(password), userId]);
      }
      return ok;
    } catch (error) {
      console.error('❌ Error verifying user password:', error);
      return false;
    }
  }

  async updateUserPassword(userId: string, newPassword: string): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      await this.db.runAsync(
        'UPDATE users SET password = ?, updated_at = ? WHERE id = ?',
        [newPassword && !isHashed(newPassword) ? await hashPassword(newPassword) : newPassword, new Date().toISOString(), userId]
      );

      console.log('✅ User password updated successfully');
    } catch (error) {
      console.error('❌ Error updating user password:', error);
      throw error;
    }
  }

  async updateUserNotifications(userId: string, notifications: {
    expenseAdded?: boolean;
    paymentReceived?: boolean;
    eventUpdated?: boolean;
    weeklyReport?: boolean;
  }): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log('💾 Updating notifications in DB for user:', userId, 'with:', notifications);
      
      // Verificar si el usuario existe
      const existingUser = await this.getUserProfile(userId);
      
      if (!existingUser) {
        console.log('👤 User not found, creating demo user:', userId);
        // Crear usuario demo si no existe
        await this.createUser({
          id: userId,
          name: 'Usuario Demo',
          username: 'demo',
          email: 'demo@splitsmart.com',
          password: 'demo123456', // Añadir password requerido
          skipPassword: true,
          autoLogin: true,
        });
        console.log('✅ Demo user created successfully');
      }
      
      const fields: string[] = [];
      const values: any[] = [];

      if (notifications.expenseAdded !== undefined) {
        fields.push('notifications_expense_added = ?');
        values.push(notifications.expenseAdded ? 1 : 0);
      }
      if (notifications.paymentReceived !== undefined) {
        fields.push('notifications_payment_received = ?');
        values.push(notifications.paymentReceived ? 1 : 0);
      }
      if (notifications.eventUpdated !== undefined) {
        fields.push('notifications_event_updated = ?');
        values.push(notifications.eventUpdated ? 1 : 0);
      }
      if (notifications.weeklyReport !== undefined) {
        fields.push('notifications_weekly_report = ?');
        values.push(notifications.weeklyReport ? 1 : 0);
      }

      fields.push('updated_at = ?');
      values.push(new Date().toISOString());
      values.push(userId);

      const query = `UPDATE users SET ${fields.join(', ')} WHERE id = ?`;
      console.log('💾 SQL Query:', query, 'Values:', values);
      
      const result = await this.db.runAsync(query, values);
      
      console.log('✅ User notifications updated successfully. Rows affected:', result.changes);
    } catch (error) {
      console.error('❌ Error updating user notifications:', error);
      throw error;
    }
  }

  async updateUserPrivacy(userId: string, privacy: {
    shareEmail?: boolean;
    sharePhone?: boolean;
    allowInvitations?: boolean;
  }): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const fields: string[] = [];
      const values: any[] = [];

      if (privacy.shareEmail !== undefined) {
        fields.push('privacy_share_email = ?');
        values.push(privacy.shareEmail ? 1 : 0);
      }
      if (privacy.sharePhone !== undefined) {
        fields.push('privacy_share_phone = ?');
        values.push(privacy.sharePhone ? 1 : 0);
      }
      if (privacy.allowInvitations !== undefined) {
        fields.push('privacy_allow_invitations = ?');
        values.push(privacy.allowInvitations ? 1 : 0);
      }

      fields.push('updated_at = ?');
      values.push(new Date().toISOString());
      values.push(userId);

      await this.db.runAsync(
        `UPDATE users SET ${fields.join(', ')} WHERE id = ?`,
        values
      );

      console.log('✅ User privacy settings updated successfully');
    } catch (error) {
      console.error('❌ Error updating user privacy:', error);
      throw error;
    }
  }

  // Función de diagnóstico para identificar tablas problemáticas
  async diagnoseTables(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log('🔍 === DIAGNÓSTICO DE TABLAS ===');
      
      // Obtener tablas del schema
      const tables = await this.db.getAllAsync(
        `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`
      );
      
      console.log('📋 Tablas encontradas en schema:', tables.map((t: any) => t.name));
      
      // Verificar cada tabla individualmente
      for (const table of tables as any[]) {
        const tableName = table.name;
        try {
          // Verificar estructura
          const columns = await this.db.getAllAsync(`PRAGMA table_info(${tableName})`);
          console.log(`🏗️ ${tableName}: ${columns.length} columnas`);
          
          // Verificar datos
          const count = await this.db.getFirstAsync(`SELECT COUNT(*) as count FROM ${tableName}`) as any;
          console.log(`📊 ${tableName}: ${count?.count || 0} registros`);
          
        } catch (error) {
          console.error(`❌ Error con tabla ${tableName}:`, error);
        }
      }
      
      console.log('🔍 === FIN DIAGNÓSTICO ===');
    } catch (error) {
      console.error('❌ Error en diagnóstico:', error);
    }
  }

  async getDatabaseStats(): Promise<{
    tables: { [tableName: string]: number };
    totalRecords: number;
    databaseSize: string;
  }> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      const stats: { [tableName: string]: number } = {};
      let totalRecords = 0;

      // Obtener todas las tablas existentes
      const tables = await this.db.getAllAsync(
        `SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'`
      );

      console.log('📋 Database tables found:', tables.map((t: any) => t.name).join(', '));

      // Contar registros en cada tabla
      for (const table of tables as any[]) {
        const tableName = table.name;
        try {
          // Verificar primero que la tabla existe y es accesible
          const tableInfo = await this.db.getAllAsync(
            `PRAGMA table_info(${tableName})`
          );
          
          if (tableInfo && tableInfo.length > 0) {
            const result = await this.db.getFirstAsync(
              `SELECT COUNT(*) as count FROM ${tableName}`
            ) as any;
            
            const count = result?.count || 0;
            stats[tableName] = count;
            
            // Para app_versions, mostrar información más detallada
            if (tableName === 'app_versions' && count > 0) {
              const versions = await this.db.getAllAsync(
                `SELECT DISTINCT version FROM app_versions ORDER BY version`
              ) as any[];
              console.log(`📱 App versions in database: ${versions.map(v => v.version).join(', ')}`);
            }
            
            totalRecords += count;
            
            if (count > 0) {
              console.log(`📊 Table ${tableName}: ${count} records`);
            }
          } else {
            console.warn(`⚠️ Table ${tableName} appears to be empty or inaccessible`);
            stats[tableName] = 0;
          }
        } catch (error) {
          console.warn(`⚠️ Error accessing table ${tableName}:`, error);
          stats[tableName] = 0;
        }
      }

      // Calcular tamaño aproximado de la base de datos
      let databaseSize = '< 1 MB';
      try {
        const sizeResult = await this.db.getFirstAsync(
          `SELECT page_count * page_size as size FROM pragma_page_count(), pragma_page_size()`
        ) as any;
        
        if (sizeResult?.size) {
          const sizeInBytes = sizeResult.size;
          const sizeInMB = sizeInBytes / (1024 * 1024);
          
          if (sizeInMB >= 1) {
            databaseSize = `${sizeInMB.toFixed(2)} MB`;
          } else {
            const sizeInKB = sizeInBytes / 1024;
            databaseSize = `${sizeInKB.toFixed(1)} KB`;
          }
        }
      } catch (error) {
        console.warn('⚠️ Error calculating database size:', error);
      }

      console.log('📊 Database statistics:', { stats, totalRecords, databaseSize });
      return {
        tables: stats,
        totalRecords,
        databaseSize
      };
    } catch (error) {
      console.error('❌ Error getting database stats:', error);
      throw error;
    }
  }

  // MIGRACIÓN DE TRANSACTIONS A SETTLEMENTS SIMPLIFICADOS
  async migrateTransactionsToSettlements(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log('🔄 Starting migration from transactions to settlements...');

      // Verificar si existe tabla transactions
      const transactionsExists = await this.db.getFirstAsync(
        `SELECT name FROM sqlite_master WHERE type='table' AND name='transactions'`
      );

      if (!transactionsExists) {
        console.log('✅ No transactions table found, migration not needed');
        return;
      }

      // Migrar calculated transactions (liquidaciones) a settlements
      const existingTransactions = await this.db.getAllAsync(
        `SELECT * FROM transactions WHERE type = 'calculated'`
      ).catch(() => []);

      let migrated = 0;
      for (const tx of existingTransactions as any[]) {
        const isPaid = tx.status === 'confirmed' || tx.confirmed_at;
        
        await this.db.runAsync(
          `INSERT OR IGNORE INTO settlements (
            id, event_id, from_participant_id, from_participant_name,
            to_participant_id, to_participant_name, amount, is_paid, paid_at,
            receipt_image, notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            tx.id, tx.event_id, tx.from_participant_id, tx.from_participant_name,
            tx.to_participant_id, tx.to_participant_name, tx.amount,
            isPaid ? 1 : 0, isPaid ? (tx.confirmed_at || tx.updated_at) : null,
            tx.receipt_image, tx.notes, tx.created_at, tx.updated_at
          ]
        );
        migrated++;
      }

      console.log(`✅ Migrated ${migrated} settlements from transactions table`);

      // Renombrar tabla transactions para backup
      await this.db.execAsync(`ALTER TABLE transactions RENAME TO transactions_backup`);
      console.log('✅ Transactions table backed up as transactions_backup');

    } catch (error: any) {
      console.error('❌ Error during migration:', error);
      throw error;
    }
  }

  // MIGRACIÓN DE DATOS A TABLA UNIFICADA (LEGACY)
  async migrateOldTablesToTransactions(): Promise<void> {
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log('🔄 Starting migration to unified transactions table...');

      // Verificar si las tablas anteriores existen
      const settlementsExists = await this.db.getFirstAsync(
        `SELECT name FROM sqlite_master WHERE type='table' AND name='settlements'`
      );
      
      const paymentsExists = await this.db.getFirstAsync(
        `SELECT name FROM sqlite_master WHERE type='table' AND name='payments'`
      );

      if (!settlementsExists && !paymentsExists) {
        console.log('✅ No old tables found, migration not needed');
        return;
      }

      let migratedSettlements = 0;
      let migratedPayments = 0;

      // Migrar settlements existentes
      if (settlementsExists) {
        const existingSettlements = await this.db.getAllAsync(
          `SELECT * FROM settlements`
        ).catch(() => []);

        for (const settlement of existingSettlements as any[]) {
          await this.db.runAsync(
            `INSERT OR IGNORE INTO transactions (id, event_id, from_participant_id, from_participant_name, 
             to_participant_id, to_participant_name, amount, type, status, date, receipt_image, 
             created_at, updated_at, confirmed_at) 
             VALUES (?, ?, ?, ?, ?, ?, ?, 'calculated', ?, ?, ?, ?, ?, ?)`,
            [
              settlement.id,
              settlement.event_id,
              settlement.from_participant_id,
              settlement.from_participant_name,
              settlement.to_participant_id,
              settlement.to_participant_name,
              settlement.amount,
              settlement.is_paid ? 'confirmed' : 'pending',
              settlement.paid_at || settlement.created_at,
              settlement.receipt_image,
              settlement.created_at,
              settlement.updated_at,
              settlement.is_paid ? settlement.paid_at : null
            ]
          );
        }
        
        migratedSettlements = existingSettlements.length;
      }

      // Migrar payments existentes
      if (paymentsExists) {
        const existingPayments = await this.db.getAllAsync(
          `SELECT * FROM payments`
        ).catch(() => []);

        for (const payment of existingPayments as any[]) {
          // Obtener nombres de participantes
          const fromParticipant = await this.db.getFirstAsync(
            `SELECT name FROM participants WHERE id = ?`,
            [payment.from_participant_id]
          ).catch(() => null) as any;
          
          const toParticipant = await this.db.getFirstAsync(
            `SELECT name FROM participants WHERE id = ?`,
            [payment.to_participant_id]
          ).catch(() => null) as any;

          await this.db.runAsync(
            `INSERT OR IGNORE INTO transactions (id, event_id, from_participant_id, from_participant_name, 
             to_participant_id, to_participant_name, amount, type, status, date, notes, receipt_image, 
             created_at, updated_at, confirmed_at) 
             VALUES (?, ?, ?, ?, ?, ?, ?, 'manual', ?, ?, ?, ?, ?, ?, ?)`,
            [
              payment.id,
              payment.event_id,
              payment.from_participant_id,
              fromParticipant?.name || 'Participante',
              payment.to_participant_id,
              toParticipant?.name || 'Participante',
              payment.amount,
              payment.is_confirmed ? 'confirmed' : 'pending',
              payment.date,
              payment.notes,
              payment.receipt_image,
              payment.created_at,
              payment.updated_at,
              payment.is_confirmed ? payment.date : null
            ]
          );
        }
        
        migratedPayments = existingPayments.length;
        
        // Eliminar tabla payments después de migrar
        await this.db.execAsync(`DROP TABLE IF EXISTS payments`);
      }

      // Eliminar tabla settlements después de migrar
      if (settlementsExists && migratedSettlements > 0) {
        await this.db.execAsync(`DROP TABLE IF EXISTS settlements`);
      }

      console.log(`✅ Migration completed: ${migratedSettlements} settlements + ${migratedPayments} payments → transactions`);
    } catch (error) {
      console.error('❌ Error during migration:', error);
      // No lanzar error para no bloquear la inicialización
      console.log('⚠️ Migration failed, but continuing with empty transactions table');
    }
  }

  // =====================================================
  // MÉTODOS DE CONSOLIDACIÓN
  // =====================================================

  async saveConsolidationAssignments(eventId: string, assignments: any[]): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log('💾 Guardando asignaciones de consolidación:', assignments);
      
      // Primero eliminar asignaciones existentes para este evento
      await this.db.runAsync(
        'DELETE FROM consolidation_assignments WHERE event_id = ?',
        [eventId]
      );

      // Insertar nuevas asignaciones
      for (const assignment of assignments) {
        await this.db.runAsync(
          `INSERT INTO consolidation_assignments (
            event_id, payer_id, payer_name, debtor_id, debtor_name, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            eventId,
            assignment.payerId,
            assignment.payerName,
            assignment.debtorId,
            assignment.debtorName,
            new Date().toISOString(),
            new Date().toISOString()
          ]
        );
      }

      console.log('✅ Asignaciones de consolidación guardadas exitosamente');
    } catch (error) {
      console.error('❌ Error guardando asignaciones de consolidación:', error);
      throw error;
    }
  }

  async getConsolidationAssignments(eventId: string): Promise<any[]> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log('🔍 Cargando asignaciones de consolidación para evento:', eventId);
      
      const assignments = await this.db.getAllAsync(
        'SELECT * FROM consolidation_assignments WHERE event_id = ? ORDER BY created_at',
        [eventId]
      ) as any[];

      console.log('✅ Asignaciones de consolidación cargadas:', assignments.length);
      return assignments.map(assignment => ({
        payerId: assignment.payer_id,
        payerName: assignment.payer_name,
        debtorId: assignment.debtor_id,
        debtorName: assignment.debtor_name,
        eventId: assignment.event_id
      }));
    } catch (error) {
      console.error('❌ Error cargando asignaciones de consolidación:', error);
      return [];
    }
  }

  async clearConsolidationAssignments(eventId: string): Promise<void> {
    await this.ensureInitialized();
    if (!this.db) throw new Error('Database not initialized');

    try {
      console.log('🗑️ Eliminando asignaciones de consolidación para evento:', eventId);
      
      await this.db.runAsync(
        'DELETE FROM consolidation_assignments WHERE event_id = ?',
        [eventId]
      );

      console.log('✅ Asignaciones de consolidación eliminadas exitosamente');
    } catch (error) {
      console.error('❌ Error eliminando asignaciones de consolidación:', error);
      throw error;
    }
  }

  // Funciones auxiliares ya definidas arriba en la clase
}

export { DatabaseService };
export const databaseService = new DatabaseService();