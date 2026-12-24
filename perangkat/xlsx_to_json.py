#!/usr/bin/env python3
"""Convert a Google Sheets .xlsx export into the JSON import format for OSIM D1."""
from __future__ import annotations
import argparse
import json
from datetime import date, datetime, time
from pathlib import Path
from openpyxl import load_workbook

PRIMARY_KEYS = {
    'Users':'user_id','Roles':'role_id','Permissions':'permission_id','Periods':'period_id','Settings':'setting_key',
    'Members':'member_id','Sekbid':'sekbid_id','Member_Roles':'member_role_id','Proker':'proker_id','Calendar':'event_id',
    'Tasks':'task_id','Meetings':'meeting_id','Attendance':'attendance_id','Announcements':'announcement_id',
    'Letters':'letter_id','Documents':'document_id','Reports':'report_id','Transactions':'transaction_id',
    'Finance_Categories':'category_id','Inventory':'inventory_id','Inventory_Movements':'movement_id',
    'Inventory_Loans':'loan_id','Page_Config':'page_key','Field_Config':'field_id','Field_Values':'value_id',
    'Lookup_Options':'option_id','File_Registry':'file_id','Activity_Log':'log_id','Backup_Log':'backup_id'
}

def normalize(value):
    if isinstance(value, (datetime, date, time)):
        return value.isoformat()
    if isinstance(value, (str, int, float, bool)) or value is None:
        return value
    return str(value)

def main():
    parser = argparse.ArgumentParser(description='Konversi ekspor Google Sheets XLSX ke JSON migrasi OSIM.')
    parser.add_argument('xlsx', help='File .xlsx hasil unduh dari Google Sheets')
    parser.add_argument('--out', default='migration/legacy-export.json', help='Lokasi JSON keluaran')
    args = parser.parse_args()

    source = Path(args.xlsx)
    if not source.is_file():
        raise SystemExit(f'File tidak ditemukan: {source}')
    workbook = load_workbook(source, data_only=True, read_only=True)
    entities = {}
    warnings = []

    for entity, primary_key in PRIMARY_KEYS.items():
        if entity not in workbook.sheetnames:
            warnings.append(f'Tab {entity} tidak ditemukan; dilewati.')
            continue
        sheet = workbook[entity]
        rows_iter = sheet.iter_rows(values_only=True)
        headers_raw = next(rows_iter, None)
        if not headers_raw:
            entities[entity] = []
            continue
        headers = [str(value).strip() if value is not None else '' for value in headers_raw]
        headers = [h for h in headers if h]
        records = []
        for row in rows_iter:
            values = list(row[:len(headers)])
            if not any(value is not None and str(value).strip() for value in values):
                continue
            record = {headers[i]: normalize(values[i]) for i in range(min(len(headers), len(values))) if headers[i]}
            if not record.get(primary_key):
                warnings.append(f'{entity}: satu baris tanpa {primary_key} dilewati.')
                continue
            if entity == 'Users':
                # Credential hashes from the legacy backend are intentionally not migrated.
                record.pop('password_hash', None)
                record.pop('password_salt', None)
                record['password_hash'] = ''
                record['password_salt'] = ''
                record['must_change_password'] = 'TRUE'
            entities.setdefault(entity, []).append(record)
        entities.setdefault(entity, records)

    result = {
        'format': 'ruang-osim-legacy-xlsx-v1',
        'source_file': source.name,
        'exported_at': datetime.now().astimezone().isoformat(),
        'entities': entities,
        'notes': [
            'Password lama sengaja tidak dipindahkan; Super Admin dibuat ulang dengan bootstrap dan password akun lain diatur ulang.',
            'File biner Google Drive tidak ikut berada di XLSX; migrasikan lampiran ke R2 secara terpisah sebelum menonaktifkan Drive.'
        ]
    }
    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    total = sum(len(items) for items in entities.values())
    print(f'Berhasil: {total} baris dari {len(entities)} tab ditulis ke {output}')
    print(f'File Registry: {len(entities.get("File_Registry", []))} referensi; file biner belum ikut dipindahkan.')
    for warning in warnings:
        print(f'PERINGATAN: {warning}')

if __name__ == '__main__':
    main()
