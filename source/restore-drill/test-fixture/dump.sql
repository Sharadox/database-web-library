--
-- PostgreSQL database dump
--

\restrict LaNlhJSo1Ln9xvQeGX2Xq1PMBCCzrYPm9cOg7O3eonlBjsOoVRvWNwkUhIpI5K3

-- Dumped from database version 18.7
-- Dumped by pg_dump version 18.7 (Ubuntu 18.7-1.pgdg26.04+5)

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET transaction_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: account; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA "account";


--
-- Name: index; Type: SCHEMA; Schema: -; Owner: -
--

CREATE SCHEMA "index";


SET default_tablespace = '';

SET default_table_access_method = "heap";

--
-- Name: account; Type: TABLE; Schema: account; Owner: -
--

CREATE TABLE "account"."account" (
    "id" "uuid" NOT NULL
);


--
-- Name: note; Type: TABLE; Schema: index; Owner: -
--

CREATE TABLE "index"."note" (
    "id" "uuid" DEFAULT "uuidv7"() NOT NULL,
    "text" "text" NOT NULL,
    CONSTRAINT "note_id_check" CHECK (("uuid_extract_version"("id") = 7))
);


--
-- Name: tag; Type: TABLE; Schema: index; Owner: -
--

CREATE TABLE "index"."tag" (
    "id" "uuid" NOT NULL,
    "note_id" "uuid" NOT NULL
);


--
-- Data for Name: account; Type: TABLE DATA; Schema: account; Owner: -
--

INSERT INTO "account"."account" VALUES ('0198f5a2-7a4c-7000-8000-000000000004');


--
-- Data for Name: note; Type: TABLE DATA; Schema: index; Owner: -
--

INSERT INTO "index"."note" VALUES ('0198f5a2-7a4c-7000-8000-000000000001', 'first');
INSERT INTO "index"."note" VALUES ('0198f5a2-7a4c-7000-8000-000000000002', 'it''s second');


--
-- Data for Name: tag; Type: TABLE DATA; Schema: index; Owner: -
--

INSERT INTO "index"."tag" VALUES ('0198f5a2-7a4c-7000-8000-000000000003', '0198f5a2-7a4c-7000-8000-000000000001');


--
-- Name: note note_pkey; Type: CONSTRAINT; Schema: index; Owner: -
--

ALTER TABLE ONLY "index"."note"
    ADD CONSTRAINT "note_pkey" PRIMARY KEY ("id");


--
-- Name: tag tag_note_id_fkey; Type: FK CONSTRAINT; Schema: index; Owner: -
--

ALTER TABLE ONLY "index"."tag"
    ADD CONSTRAINT "tag_note_id_fkey" FOREIGN KEY ("note_id") REFERENCES "index"."note"("id") ON UPDATE CASCADE ON DELETE CASCADE;


--
-- PostgreSQL database dump complete
--

\unrestrict LaNlhJSo1Ln9xvQeGX2Xq1PMBCCzrYPm9cOg7O3eonlBjsOoVRvWNwkUhIpI5K3

