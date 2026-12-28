"""Versioned measurement SQL structure and finite model only; no live SQL proof."""
from __future__ import annotations

import hashlib
import itertools
import re
from pathlib import Path

import pytest

from test_base_tables_schema import split_columns
from test_curated_projection import BASE_SLUG_REGION, G_CONTRACT, O1

ROOT = Path(__file__).resolve().parents[1]
VIEW = (ROOT / 'migrations/R__secure_views.sql').read_text()
WRITER = (ROOT / 'migrations/R__proc_upsert_roast.sql').read_text()
K5 = ['first_crack_at_utc', 'beans_added_at_utc', 'beans_dropped_at_utc',
      'total_roast_seconds', 'development_time_percent']
V1 = BASE_SLUG_REGION[BASE_SLUG_REGION.index('  object_construct_keep_null('):BASE_SLUG_REGION.index(' as summary,')]
V2_START = VIEW.index("  when typeof(r.summary:curated_version)")
TYPE_END = VIEW.index('\n  then case\n', V2_START)
V2_THEN = VIEW.index('\n  then\n', TYPE_END)
SELECTOR = VIEW[V2_START:V2_THEN]
V2 = VIEW[V2_THEN + len('\n  then\n'):VIEW.index(' as summary,', V2_THEN)]
START = '  -- v2 create grammar; absence is declared, never inferred from raw null.\n'
END = "  if (typeof(v_payload:roasted_at_utc) not in ('VARCHAR', 'NULL_VALUE')) then"
GUARD = WRITER[WRITER.index(START):WRITER.index(END)]


def member(key: str) -> str:
    """Return the fixed-path membership expression required by the contract."""
    return f"array_contains('{key}'::variant, r.summary:unavailable)"


def compact(text: str) -> str:
    """Normalise SQL whitespace while preserving every quoted literal byte."""
    parts = re.split(r"('(?:''|[^'])*')", text)
    return ''.join(part if index % 2 else re.sub(r'\s+', ' ', part)
                   for index, part in enumerate(parts)).strip()


@pytest.mark.parametrize(('sql', 'expected'), [
    ("  case\n  when true\tthen  1  end  ", "case when true then 1 end"),
    ("  select\n  'a  b\tc'  ", "select 'a  b\tc'"),
    ("  select\n  'a''  b\tc'  ", "select 'a''  b\tc'"),
])
def test_compact_preserves_literal_bytes(sql: str, expected: str) -> None:
    """Collapse structural whitespace without changing SQL string content."""
    assert compact(sql) == expected


def pairs() -> dict[str, str]:
    """Read the v2 projection without interpreting SQL semantics."""
    body = V2[V2.index('object_construct_keep_null(') + len('object_construct_keep_null('):V2.rindex(')')]
    entries = split_columns(body)
    assert len(entries) == 16
    return {entries[i].strip().strip("'"): entries[i + 1].strip() for i in range(0, len(entries), 2)}


def test_sql_v1_1_literal_bytes() -> None:
    assert VIEW.count(V1) == 1


def test_sql_v1_2_selector() -> None:
    assert '  case\n  when r.summary:curated_version is null then\n' + V1 in VIEW


def test_sv2_1_discriminator_and_membership_bounds() -> None:
    assert "typeof(r.summary:curated_version) = 'INTEGER'" in SELECTOR
    assert 'r.summary:curated_version = 2::variant' in SELECTOR
    assert "typeof(r.summary:unavailable) = 'ARRAY'" in SELECTOR
    expected = 'when array_size(r.summary:unavailable) = ' + ' + '.join(f'iff({member(k)}, 1, 0)' for k in K5)
    assert compact(expected) in compact(SELECTOR)


def test_sv2_order_exact_reconstruction() -> None:
    expected = 'and r.summary:unavailable = to_variant(array_construct_compact( ' + ', '.join(f"iff({member(k)}, '{k}', null)" for k in K5) + ' ))'
    assert compact(expected) in compact(SELECTOR)


@pytest.mark.parametrize('key', K5)
def test_sv2_2_value_guards(key: str) -> None:
    value = pairs()[key]
    assert value.startswith(f'case when not {member(key)} and ')
    assert set(re.findall(r'r\.summary:([a-z_]+)', value)) == {key, 'unavailable'}
    if key in K5[:3]:
        assert f"typeof(r.summary:{key}) = 'VARCHAR'" in value
        assert f"regexp_like(r.summary:{key}::string, '{G_CONTRACT}')" in value
    else:
        assert f"typeof(r.summary:{key}) in ('INTEGER', 'DECIMAL', 'DOUBLE')" in value
    assert value.endswith('else null end')


def test_sv2_start_unchanged_guard() -> None:
    assert 'array_contains' not in pairs()['started_at_utc']
    assert f"regexp_like(r.summary:started_at_utc::string, '{G_CONTRACT}')" in pairs()['started_at_utc']


@pytest.mark.parametrize('key', K5)
def test_sv2_3_marker_requires_sql_absence(key: str) -> None:
    assert f"iff({member(key)} and r.summary:{key} is null, '{key}', null)" in pairs()['unavailable']


def test_sv2_3_marker_literal_order_and_closure() -> None:
    expected = 'array_construct_compact( ' + ', '.join(f"iff({member(k)} and r.summary:{k} is null, '{k}', null)" for k in K5) + ' )'
    assert compact(pairs()['unavailable']) == compact(expected)


def test_sv2_4_final_fail_closed_branch() -> None:
    assert V2.endswith('\n  else null end')


def test_sv2_6_key_list() -> None:
    assert list(pairs()) == ['curated_version', *O1, 'unavailable']
    assert pairs()['curated_version'] == '2'


def test_w1_guard_create_only_before_transaction() -> None:
    prefix = WRITER[:WRITER.index(START)]
    assert prefix.endswith("  if (typeof(v_payload:contributed_to_learning) <> 'BOOLEAN'\n      or typeof(v_payload:summary) <> 'OBJECT') then\n    raise invalid_payload;\n  end if;\n\n")
    assert WRITER.index(START) < WRITER.index(END) < WRITER.index('select current_transaction()')
    assert WRITER.index('  else\n  if (array_size(object_keys(v_payload)) <> 13') < WRITER.index(START)


# Each entry is an independent fail-closed guard obligation, not an SQL emulator.
WRITER_GUARDS = {
    'trigger': 'if (v_payload:summary:curated_version is not null) then',
    'version_type': "if (coalesce(typeof(v_payload:summary:curated_version) <> 'INTEGER', true)) then",
    'version_value': 'if (coalesce(v_payload:summary:curated_version::number <> 2, true)) then',
    'key_cap': 'if (coalesce(array_size(v_summary_keys) > 8, true)) then',
    'key_set': "if (coalesce(v_summary_key not in ('curated_version', 'unavailable', 'started_at_utc', 'first_crack_at_utc', 'beans_added_at_utc', 'beans_dropped_at_utc', 'total_roast_seconds', 'development_time_percent'), true)) then",
    'array_presence_type': "if (coalesce(typeof(v_payload:summary:unavailable) <> 'ARRAY', true)) then",
    'array_cap': 'if (coalesce(array_size(v_unavailable) > 5, true)) then',
    'empty_array_loop': 'if (array_size(v_unavailable) > 0) then',
    'entry_type': "if (coalesce(typeof(v_measurement) <> 'VARCHAR', true)) then",
    'rank_known': 'v_rank is null',
    'rank_increasing': 'coalesce(v_rank <= v_previous_rank, true)',
    'start_type': "if (coalesce(typeof(v_payload:summary:started_at_utc) <> 'VARCHAR', true)) then",
    'start_grammar': f"coalesce(not regexp_like(v_payload:summary:started_at_utc::string, '{G_CONTRACT}'), true)",
    'start_instant': 'or try_to_timestamp_tz(v_payload:summary:started_at_utc::string) is null',
    'declaration': 'if (array_contains(to_variant(v_summary_key), v_unavailable)) then',
    'sql_absence': 'if (v_measurement is not null) then',
    'observed_type': "if (coalesce(typeof(v_measurement) <> 'VARCHAR', true)) then",
    'observed_grammar': f"coalesce(not regexp_like(v_measurement::string, '{G_CONTRACT}'), true)",
    'observed_instant': 'or try_to_timestamp_tz(v_measurement::string) is null',
    'numeric_type': "if (coalesce(typeof(v_measurement) not in ('INTEGER', 'DECIMAL', 'DOUBLE'), true)) then",
    'finite_nan': "'NaN'::double",
    'finite_positive_inf': "'inf'::double",
    'finite_negative_inf': "'-inf'::double",
    'finite_unknown': "if (coalesce(v_measurement::double in ('NaN'::double, 'inf'::double, '-inf'::double), true)) then",
}


@pytest.mark.parametrize('name', WRITER_GUARDS)
def test_w2_independent_guard(name: str) -> None:
    token = WRITER_GUARDS[name]
    # Identical VARCHAR checks protect separate declaration and value loops.
    # Anchor each obligation to its own branch so the other cannot mask removal.
    region = GUARD
    if name == 'entry_type':
        start = GUARD.index('for v_unavailable_index in ')
        region = GUARD[start:GUARD.index('v_previous_rank := v_rank;', start)]
    elif name == 'observed_type':
        start = GUARD.index('elseif (v_measurement_index < 3) then')
        region = GUARD[start:GUARD.index('      else\n', start)]
    assert token in region
    # The immediately enclosing guard must reject through the existing error.
    tail = region[region.index(token):]
    assert tail.index('raise invalid_payload;') < tail.index('end if;')


def test_w2_loop_and_access_binding() -> None:
    for token in ['v_summary_keys := object_keys(v_payload:summary);',
                  'for v_summary_index in 0 to array_size(v_summary_keys) - 1 do',
                  'v_summary_key := get(v_summary_keys, v_summary_index)::string;',
                  'v_unavailable := v_payload:summary:unavailable;',
                  'for v_unavailable_index in 0 to array_size(v_unavailable) - 1 do',
                  'v_measurement := get(v_unavailable, v_unavailable_index);',
                  'v_rank := array_position(v_measurement, v_measurement_keys);',
                  'v_previous_rank := -1;', 'v_previous_rank := v_rank;',
                  'for v_measurement_index in 0 to 4 do',
                  'v_summary_key := get(v_measurement_keys, v_measurement_index)::string;',
                  'v_measurement := get(v_payload:summary, v_summary_key);',
                  'elseif (v_measurement_index < 3) then']:
        assert token in GUARD
    assert GUARD.index("typeof(v_payload:summary:curated_version)") < GUARD.index('v_payload:summary:curated_version::number')
    assert GUARD.index("typeof(v_measurement) not in") < GUARD.index('v_measurement::double')


def test_w3_unchanged_writer_regions() -> None:
    declarations = """  v_summary_keys array;
  v_summary_key string;
  v_unavailable array;
  v_measurement_keys array default array_construct('first_crack_at_utc', 'beans_added_at_utc', 'beans_dropped_at_utc', 'total_roast_seconds', 'development_time_percent');
  v_measurement variant;
  v_rank int;
  v_previous_rank int;
"""
    original = WRITER.replace(declarations, '').replace(GUARD, '')
    assert hashlib.sha256(original.encode()).hexdigest() == 'f31794c8cec3eb3671fde0ecf151ea5009033b10d9a8e22d47b5e475e413fc57'
    assert [line.strip() for line in re.findall(r"^  +return [^;]+;", WRITER, re.MULTILINE)] == [
        "return object_construct('patch_version', 1, 'cloud_roast_id', v_id, 'fields', v_outcomes);",
        "return object_construct('cloud_roast_id', v_id, 'public_slug', v_slug);"]


def measurement_checkout_root(test_file: Path) -> Path:
    """Resolve only the two admitted absolute measurement-test layouts."""
    if not test_file.is_absolute() or '..' in test_file.parts:
        raise ValueError('measurement test path must use an admitted absolute layout')
    if test_file.parts[-4:] == ('snowflake', 'mutants', 'tests', 'test_measurements_v2.py'):
        return test_file.parents[3]
    if test_file.parts[-3:] == ('snowflake', 'tests', 'test_measurements_v2.py'):
        return test_file.parents[2]
    raise ValueError('unknown measurement test layout')


def load_measurement_reader(test_file: Path) -> str:
    """Read the actual reader from the bound checkout; missing files fail closed."""
    return (measurement_checkout_root(test_file) / 'lib' / 'roast.ts').read_text(encoding='utf-8')


@pytest.mark.parametrize('layout', ['tests', 'mutants/tests'])
def test_w4_reader_layout_binding(tmp_path: Path, layout: str) -> None:
    reader = tmp_path / 'lib' / 'roast.ts'
    reader.parent.mkdir()
    reader.write_text('actual checkout reader', encoding='utf-8')
    test_file = tmp_path / 'snowflake' / layout / 'test_measurements_v2.py'
    assert measurement_checkout_root(test_file) == tmp_path
    assert load_measurement_reader(test_file) == 'actual checkout reader'


@pytest.mark.parametrize('test_file', [
    Path('snowflake/tests/test_measurements_v2.py'),
    Path('/checkout/snowflake/tests/../tests/test_measurements_v2.py'),
    Path('/checkout/tests/test_measurements_v2.py'),
    Path('/checkout/snowflake/other/tests/test_measurements_v2.py'),
    Path('/checkout/snowflake/tests/other.py'),
])
def test_w4_reader_unknown_layout_fails_closed(test_file: Path) -> None:
    with pytest.raises(ValueError):
        load_measurement_reader(test_file)


@pytest.mark.parametrize('layout', ['tests', 'mutants/tests'])
def test_w4_reader_missing_file_fails_closed(tmp_path: Path, layout: str) -> None:
    test_file = tmp_path / 'snowflake' / layout / 'test_measurements_v2.py'
    with pytest.raises(FileNotFoundError):
        load_measurement_reader(test_file)


def test_w4_k5_cross_file_parity() -> None:
    writer_list = re.search(r'v_measurement_keys array default array_construct\(([^;]+)\);', WRITER)
    assert writer_list
    assert re.findall(r"'([a-z_]+)'", writer_list[1]) == K5
    ts = load_measurement_reader(Path(__file__))
    ts_list = re.search(r'const K5\s*=\s*\[([^]]+)\]', ts)
    assert ts_list
    assert re.findall(r'[\"\']([a-z_]+)[\"\']', ts_list[1]) == K5
    reconstructed = SELECTOR[SELECTOR.index('and r.summary:unavailable ='):]
    assert re.findall(r", '([a-z_]+)', null\)", reconstructed) == K5


def test_recompute_does_not_interpret_version() -> None:
    sql = (ROOT / 'migrations/R__proc_recompute_summary.sql').read_text()
    assert 'curated_version' not in sql and 'unavailable' not in sql


def test_sv2_order_all_32_subsets_and_294_permutations_independent_oracle() -> None:
    """Check a finite declaration model only; this does not execute Snowflake SQL."""
    # Finite model oracle only: sort by fixed ranks, not membership rebuilding.
    ranks = {'first_crack_at_utc': 0, 'beans_added_at_utc': 1,
             'beans_dropped_at_utc': 2, 'total_roast_seconds': 3,
             'development_time_percent': 4}
    projection_order = re.findall(r", '([a-z_]+)', null\)", SELECTOR[SELECTOR.index('and r.summary:unavailable ='):])
    assert projection_order == K5
    accepted = rejected = 0
    for size in range(6):
        for declaration in itertools.permutations(K5, size):
            expected = list(declaration) == sorted(declaration, key=ranks.__getitem__)
            reconstructed = [key for key in projection_order if key in declaration]
            actual = len(declaration) == len(set(declaration)) and list(declaration) == reconstructed
            assert actual == expected
            accepted += actual
            rejected += not actual
    assert (accepted, rejected) == (32, 294)
    assert [K5[1], K5[0]] != [k for k in projection_order if k in K5[:2]]


# Approved v2 grammar snapshot: every connective, rejection and branch is closed.
EXPECTED_WRITER_GUARD = """  -- v2 create grammar; absence is declared, never inferred from raw null.
  if (v_payload:summary:curated_version is not null) then
    if (coalesce(typeof(v_payload:summary:curated_version) <> 'INTEGER', true)) then
      raise invalid_payload;
    end if;
    if (coalesce(v_payload:summary:curated_version::number <> 2, true)) then
      raise invalid_payload;
    end if;
    v_summary_keys := object_keys(v_payload:summary);
    if (coalesce(array_size(v_summary_keys) > 8, true)) then
      raise invalid_payload;
    end if;
    for v_summary_index in 0 to array_size(v_summary_keys) - 1 do
      v_summary_key := get(v_summary_keys, v_summary_index)::string;
      if (coalesce(v_summary_key not in ('curated_version', 'unavailable', 'started_at_utc', 'first_crack_at_utc', 'beans_added_at_utc', 'beans_dropped_at_utc', 'total_roast_seconds', 'development_time_percent'), true)) then
        raise invalid_payload;
      end if;
    end for;
    if (coalesce(typeof(v_payload:summary:unavailable) <> 'ARRAY', true)) then
      raise invalid_payload;
    end if;
    v_unavailable := v_payload:summary:unavailable;
    if (coalesce(array_size(v_unavailable) > 5, true)) then
      raise invalid_payload;
    end if;
    v_previous_rank := -1;
    if (array_size(v_unavailable) > 0) then
      for v_unavailable_index in 0 to array_size(v_unavailable) - 1 do
        v_measurement := get(v_unavailable, v_unavailable_index);
        if (coalesce(typeof(v_measurement) <> 'VARCHAR', true)) then
          raise invalid_payload;
        end if;
        v_rank := array_position(v_measurement, v_measurement_keys);
        if (v_rank is null or coalesce(v_rank <= v_previous_rank, true)) then
          raise invalid_payload;
        end if;
        v_previous_rank := v_rank;
      end for;
    end if;
    if (coalesce(typeof(v_payload:summary:started_at_utc) <> 'VARCHAR', true)) then
      raise invalid_payload;
    end if;
    if (coalesce(not regexp_like(v_payload:summary:started_at_utc::string, '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,9})?(Z|[+-][0-9]{2}:[0-9]{2})$'), true)
        or try_to_timestamp_tz(v_payload:summary:started_at_utc::string) is null) then
      raise invalid_payload;
    end if;
    for v_measurement_index in 0 to 4 do
      v_summary_key := get(v_measurement_keys, v_measurement_index)::string;
      v_measurement := get(v_payload:summary, v_summary_key);
      if (array_contains(to_variant(v_summary_key), v_unavailable)) then
        if (v_measurement is not null) then
          raise invalid_payload;
        end if;
      elseif (v_measurement_index < 3) then
        if (coalesce(typeof(v_measurement) <> 'VARCHAR', true)) then
          raise invalid_payload;
        end if;
        if (coalesce(not regexp_like(v_measurement::string, '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,9})?(Z|[+-][0-9]{2}:[0-9]{2})$'), true)
            or try_to_timestamp_tz(v_measurement::string) is null) then
          raise invalid_payload;
        end if;
      else
        if (coalesce(typeof(v_measurement) not in ('INTEGER', 'DECIMAL', 'DOUBLE'), true)) then
          raise invalid_payload;
        end if;
        if (coalesce(v_measurement::double in ('NaN'::double, 'inf'::double, '-inf'::double), true)) then
          raise invalid_payload;
        end if;
      end if;
    end for;
  end if;

"""

def test_w2_complete_normalised_guard() -> None:
    """Reject any changed connective or added writer branch."""
    assert compact(GUARD) == compact(EXPECTED_WRITER_GUARD)


def expected_view_v2() -> str:
    """Build the closed expected SQL from contract literals, never source tokens."""
    membership = ' + '.join(f'iff({member(k)}, 1, 0)' for k in K5)
    ordered = ', '.join(f"iff({member(k)}, '{k}', null)" for k in K5)
    selector = (
        "when typeof(r.summary:curated_version) = 'INTEGER' and r.summary:curated_version = 2::variant "
        "and typeof(r.summary:unavailable) = 'ARRAY' then case "
        f"when array_size(r.summary:unavailable) = {membership} "
        f"and r.summary:unavailable = to_variant(array_construct_compact( {ordered} )) then "
    )
    values = ["'curated_version', 2"]
    for key in O1:
        declaration = f'not {member(key)} and ' if key in K5 else ''
        if key in O1[:4]:
            check = f"typeof(r.summary:{key}) = 'VARCHAR' and regexp_like(r.summary:{key}::string, '{G_CONTRACT}')"
            value = f'r.summary:{key}::string'
        else:
            check = f"typeof(r.summary:{key}) in ('INTEGER', 'DECIMAL', 'DOUBLE')"
            value = f'r.summary:{key}'
        values.append(f"'{key}', case when {declaration}{check} then {value} else null end")
    markers = ', '.join(f"iff({member(k)} and r.summary:{k} is null, '{k}', null)" for k in K5)
    values.append(f"'unavailable', array_construct_compact( {markers} )")
    return selector + 'object_construct_keep_null( ' + ', '.join(values) + ' ) else null end else null end'


def test_sv2_complete_normalised_expression() -> None:
    """Pin the entire summary CASE from the stable prefix through its alias."""
    prefix = BASE_SLUG_REGION[:BASE_SLUG_REGION.index('  object_construct_keep_null(')]
    start = VIEW.index('create or replace secure view roast_by_slug')
    end = VIEW.index(' as summary,', start) + len(' as summary,')
    actual = VIEW[start:end]
    expected = (prefix + '  case\n  when r.summary:curated_version is null then\n'
                + V1 + '\n  ' + expected_view_v2() + ' as summary,')
    assert compact(actual) == compact(expected)


def test_sv2_array_operations_only_inside_type_guard() -> None:
    """The array type guard must precede a separate CASE containing every operation."""
    outer = VIEW[V2_START:TYPE_END]
    assert compact(outer) == (
        "when typeof(r.summary:curated_version) = 'INTEGER' and r.summary:curated_version = 2::variant "
        "and typeof(r.summary:unavailable) = 'ARRAY'"
    )
    assert 'array_' not in outer
    assert SELECTOR[TYPE_END - V2_START:].startswith('\n  then case\n  when array_size(')


def test_w2_timestamp_types_precede_cast_guards() -> None:
    """Independent IF statements establish string types before timestamp casts."""
    for expr in ['v_payload:summary:started_at_utc', 'v_measurement']:
        expected = (
            f"if (coalesce(typeof({expr}) <> 'VARCHAR', true)) then "
            "raise invalid_payload; end if; "
            f"if (coalesce(not regexp_like({expr}::string, '{G_CONTRACT}'), true) "
            f"or try_to_timestamp_tz({expr}::string) is null) then raise invalid_payload; end if;"
        )
        assert compact(expected) in compact(GUARD)
