import json, math, pathlib, unittest
from reference import direct,inverse,rectangle,parallel_sweep,plane,area,clip,csc,csc_schedule,arc_schedule,parallel_sweep_invariants,appendix_q,vector_sum
ROOT=pathlib.Path(__file__).parent

class IndependentValidation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        p=ROOT/'work'/'production-output.json'
        if not p.exists(): raise RuntimeError('Run exporter first: npx --yes bun tools/independent-iamsar-validation/export.ts')
        cls.data=json.loads(p.read_text())
        cls.spec=json.loads((ROOT/'fixtures.json').read_text())
    def test_model_declaration_present_and_spherical_radius_absent_in_operational_geometry(self):
        m=self.data.get('modelDeclaration')
        self.assertIsNotNone(m)
        self.assertEqual(m['geodeticDatum'],'WGS-84')
        self.assertEqual(m['crs'],'EPSG:4326')
        self.assertIn('Vincenty',m['calculationModel'])
        self.assertIn('presentation-only',m['renderSeparation'])
        for rel in ('src/lib/sar/geodesic.ts','src/lib/sar/geo.ts'):
            text=(ROOT.parent.parent/rel).read_text()
            self.assertFalse(any(line.strip().startswith(('const R','export const R')) and '3440' in line for line in text.splitlines()))
            self.assertTrue('geodesic' in text)
    def test_fixture_a_rotated_rectangles_and_prod_waypoints(self):
        self.assertEqual(len(self.data['fixtures']),7)
        review_required=[]
        for f in self.data['fixtures']:
            with self.subTest(fixture=f['id']):
                i=f['input']; reference_waypoints=parallel_sweep((i['center']['lat'],i['center']['lng']),i['lengthNm'],i['widthNm'],i['spacingNm'],i['orientationDeg'])
                self.assertEqual(len(f['output']['segments']),2*(len(reference_waypoints)//2)-1)
                self.assertEqual(len(reference_waypoints),len(f['output']['waypoints']))
                waypoint_errors=[inverse(p['lat'],p['lng'],q[0],q[1])[0] for p,q in zip(f['output']['waypoints'],reference_waypoints)]
                max_geometry_error=max(waypoint_errors)
                search=f['output']['segments'][::2]
                expected_leg=i['lengthNm']-i['spacingNm']
                for idx,s in enumerate(search):
                    d,az,_=inverse(s['from']['lat'],s['from']['lng'],s['to']['lat'],s['to']['lng'])
                    bearing_delta=abs((az-i['orientationDeg']+90)%180-90)
                    max_geometry_error=max(max_geometry_error,abs(d-expected_leg))
                    if bearing_delta>1e-6: max_geometry_error=max(max_geometry_error,1)
                for s in f['output']['segments'][1::2]:
                    max_geometry_error=max(max_geometry_error,abs(inverse(s['from']['lat'],s['from']['lng'],s['to']['lat'],s['to']['lng'])[0]-i['spacingNm']))
                self.assertEqual(f['output']['csp'],f['output']['waypoints'][0]);self.assertEqual(f['output']['exitPoint'],f['output']['waypoints'][-1])
                if max_geometry_error>.0002: review_required.append(f['id'])
                # Rotation & multi-location invariants (prompt §4/§4.1/§4.2) — measured independently.
                inv=parallel_sweep_invariants(f['output']['waypoints'],f['output']['segments'],i['lengthNm'],i['widthNm'],i['spacingNm'],i['orientationDeg'])
                self.assertEqual(inv['laneCount'],inv['expectedLaneCount'])
                self.assertEqual(inv['waypointCount'],inv['expectedWaypointCount'])
                self.assertLess(inv['maxLegLengthDeltaNm'],1e-6)
                self.assertLess(inv['maxConnectorSpacingDeltaNm'],1e-6)
                self.assertLess(inv['maxLegParallelismDevDeg'],1e-6)
        # Coordinate comparison threshold reflects 6-decimal coordinate rounding only.
        # After the geodesic correction the production geometry matches the independent
        # WGS-84 reference on every fixture; any residual above the gate stays reported.
        self.assertEqual(review_required,[])
    def test_fixture_b_exact_gap_overlap_areas(self):
        # Independent planar NM reference for 100x40 rectangles; A2 shifts by 0, +0.1 gap, -0.1 overlap.
        cases=[([(0,0),(50,0),(50,40),(0,40)],[(50,0),(100,0),(100,40),(50,40)],0,0),
               ([(0,0),(49.9,0),(49.9,40),(0,40)],[(50,0),(100,0),(100,40),(50,40)],4,0),
               ([(0,0),(50,0),(50,40),(0,40)],[(49.9,0),(100,0),(100,40),(49.9,40)],0,4)]
        overall=[(0,0),(100,0),(100,40),(0,40)]
        for a,b,gap,overlap in cases:
            ov=area(clip(a,b)); union=area(a)+area(b)-ov; unassigned=area(overall)-union
            self.assertAlmostEqual(ov,overlap,places=6);self.assertAlmostEqual(unassigned,gap,places=6)
    def test_fixture_b_production_polygons_against_reference(self):
        statuses={}
        for item,gap_expected,overlap_expected in [(next(x for x in self.data['areaFixtures'] if x['id']=='B1'),0,0),
                                                   (next(x for x in self.data['areaFixtures'] if x['id']=='B2'),4,0),
                                                   (next(x for x in self.data['areaFixtures'] if x['id']=='B3'),0,4)]:
            with self.subTest(fixture=item['id']):
                pl=lambda polygon:[plane((p['lat'],p['lng']),(0,0)) for p in polygon]
                overall=pl(item['overall']);a=pl(item['a']);b=pl(item['b'])
                latlng_a=item['a'];latlng_b=item['b']
                a_inside=clip(a,overall);b_inside=clip(b,overall);intersection=area(clip(a_inside,b_inside))
                gap=area(overall)-(area(a_inside)+area(b_inside)-intersection)
                outside=area(a)-area(a_inside)+area(b)-area(b_inside)
                tolerance=1e-6 # deterministic clipping round-off only, not a geography allowance
                expected=item['expected']
                shared_ok=True
                if expected.get('sharedBoundaryNm',0)>0:
                    if item.get('kind')=='canonical-subdivision':
                        # B1: kedua polygon memakai koordinat shared edge yang sama persis.
                        shared=0.
                        for i in range(len(a)):
                            p1=latlng_a[i];p2=latlng_a[(i+1)%len(latlng_a)]
                            for j in range(len(b)):
                                q1=latlng_b[j];q2=latlng_b[(j+1)%len(latlng_b)]
                                same=all(abs(x-y)<1e-9 for x,y in ((p1['lat'],q2['lat']),(p1['lng'],q2['lng']),(p2['lat'],q1['lat']),(p2['lng'],q1['lng'])))
                                directm=all(abs(x-y)<1e-9 for x,y in ((p1['lat'],q1['lat']),(p1['lng'],q1['lng']),(p2['lat'],q2['lat']),(p2['lng'],q2['lng'])))
                                if same or directm:
                                    shared=max(shared,inverse(p1['lat'],p1['lng'],p2['lat'],p2['lng'])[0])
                        shared_ok=abs(shared-expected['sharedBoundaryNm'])<=.0002
                    else:
                        # B3 (manual overlap): record SharedBoundary canonical pilihan planner —
                        # koordinatnya harus menjadi salah satu edge polygon A, panjang benar.
                        sb=item.get('sharedBoundary')
                        self.assertIsNotNone(sb)
                        self.assertTrue(sb['plannerConfirmed'])
                        sbc=sb['coordinates']
                        matches=[i for i in range(len(latlng_a)) for pair in ((latlng_a[i],latlng_a[(i+1)%len(latlng_a)]),) if all(abs(p['lat']-q['lat'])<1e-12 and abs(p['lng']-q['lng'])<1e-12 for p,q in zip(sbc,pair))]
                        shared_ok=len(matches)>0
                        shared_ok=shared_ok and abs(inverse(sbc[0]['lat'],sbc[0]['lng'],sbc[1]['lat'],sbc[1]['lng'])[0]-expected['sharedBoundaryNm'])<=.0002
                    self.assertAlmostEqual(item['productionSharedBoundaryNm'],expected['sharedBoundaryNm'],places=6)
                statuses[item['id']]=('PASS' if abs(gap-gap_expected)<=tolerance and abs(intersection-overlap_expected)<=tolerance and outside<=tolerance and shared_ok else 'REVIEW_REQUIRED')
                self.assertTrue(math.isfinite(gap));self.assertTrue(math.isfinite(intersection));self.assertGreaterEqual(outside,-tolerance)
                # Production's own declared measurement must agree with the independent measurement.
                pm=item['productionMeasurement']
                self.assertAlmostEqual(pm['gapNm2'],gap_expected,delta=tolerance)
                self.assertAlmostEqual(pm['overlapNm2'],overlap_expected,delta=tolerance)
                self.assertLessEqual(pm['outsideNm2'],tolerance)
                self.assertAlmostEqual(pm['unionNm2'],expected['unionNm2'],delta=tolerance)
        # Geodesic + canonical boundary correction: production now meets the exact
        # expected arithmetic; nothing was passed via a widened tolerance.
        self.assertEqual(statuses,{'B1':'PASS','B2':'PASS','B3':'PASS'})
        b1=next(x for x in self.data['areaFixtures'] if x['id']=='B1')
        b2=next(x for x in self.data['areaFixtures'] if x['id']=='B2')
        b3=next(x for x in self.data['areaFixtures'] if x['id']=='B3')
        self.assertEqual(b1['productionMeasurement']['classification'],'EXACT_ADJACENCY')
        self.assertEqual(b2['productionMeasurement']['classification'],'UNASSIGNED_SEARCH_AREA_DETECTED')
        self.assertEqual(b3['productionMeasurement']['classification'],'OVERLAP_DETECTED')
        self.assertTrue(b3['sharedBoundary']['plannerConfirmed'])
        # B3: planner confirmation must NOT have moved the manual polygons (§7.2) —
        # A still ends at x=0, B still starts at x=-0.1 in the local plane.
        plane_a=plane([(p['lat'],p['lng']) for p in b3['a']][1],(0,0))
        plane_b=plane([(p['lat'],p['lng']) for p in b3['b']][0],(0,0))
        self.assertAlmostEqual(plane_a[0],0.0,places=9)
        self.assertAlmostEqual(plane_b[0],-0.1,places=9)
    def test_geodesic_roundtrip_and_rotation_invariants(self):
        for bearing in (0,45,90,135,180,270,315):
            p=direct(12.3,179.7,bearing,20); d,az,_=inverse(12.3,179.7,*p);self.assertAlmostEqual(d,20,places=7);self.assertLess(abs(((az-bearing+180)%360)-180),1e-7)
        self.assertAlmostEqual(inverse(0,0,*direct(0,0,90,1))[0],1,places=8)
    def test_fixture_f_csc_equation_cycle_and_advance(self):
        q=self.spec['csc'];r=csc(q['spacingNm'],q['aircraftTasKts'],q['legLengthNm']);self.assertEqual(r['vessel_speed_kts'],q['expectedVesselSpeedKts']);self.assertEqual(r['cycle_minutes'],q['expectedCycleMinutes']);self.assertAlmostEqual(r['advance_nm'],q['expectedVesselAdvanceNm'])
        for s in (.5,1,2,4,8):
            q=csc(s,120,10);self.assertAlmostEqual(q['advance_nm'],s)
    def test_production_csc_inputs_equal_fixture_values(self):
        self.assertEqual(self.data['csc']['plannedVesselSpeedKts'],20)
    def test_csc_theoretical_baseline_passes_all_ten_midpoints(self):
        c=self.data['csc'];legs=c['segments'];track_start=c['vesselTrackStart'];track_end=c['vesselTrackEnd']
        ideal=csc_schedule(legs,track_start,track_end,c['aircraftTasKts'],c['plannedVesselSpeedKts'],0)
        self.assertEqual(len(ideal),10)
        self.assertEqual(c['idealBaselineStatus'],'THEORETICAL_BASELINE_PASS')
        for row in ideal:
            self.assertLessEqual(row['separationNm'],.0002)
        for app_row,ref_row in zip(c['idealRows'],ideal):
            # Production vs independent reference on the ideal baseline (REFERENCE_IMPLEMENTATION_MATCH).
            self.assertLessEqual(inverse(app_row['aircraftMidpoint']['lat'],app_row['aircraftMidpoint']['lng'],ref_row['aircraftMidpoint']['lat'],ref_row['aircraftMidpoint']['lng'])[0],.0002)
            self.assertLessEqual(inverse(app_row['vesselPosition']['lat'],app_row['vesselPosition']['lng'],ref_row['vesselPosition']['lat'],ref_row['vesselPosition']['lng'])[0],.0002)
            self.assertAlmostEqual(app_row['expectedCrossingTimeMinutes'],ref_row['expectedCrossingTimeMinutes'],places=6)
        # Cycle invariant: consecutive midpoint times differ by (L+S)/Va*60 = 6 min.
        for i in range(1,len(ideal)):
            self.assertAlmostEqual(ideal[i]['expectedCrossingTimeMinutes']-ideal[i-1]['expectedCrossingTimeMinutes'],6.0,places=6)
        # Initial phase audit exists and is aligned.
        phase=c.get('idealInitialPhase')
        self.assertIsNotNone(phase)
        self.assertTrue(phase['aligned'])
        self.assertLessEqual(abs(phase['firstMidpointPhaseOffsetNm']),.0002)
        # Turn-time and turn-arc scenarios MUST still show the operational mismatch.
        production=c['productionMidpoints']
        self.assertTrue(any(x['separationNm']>.0002 for x in production))
        self.assertEqual(c['productionValidationLevel'],'OPERATIONAL_MISMATCH')
        arc=c['arcSimulation']
        self.assertEqual(arc['validationLevel'],'OPERATIONAL_MISMATCH')
        ref_arc=arc_schedule(legs,track_start,track_end,c['aircraftTasKts'],c['plannedVesselSpeedKts'],arc['turnArcRadiusNm'])
        self.assertEqual(len(ref_arc),10)
        for app_row,ref_row in zip(arc['rows'],ref_arc):
            self.assertAlmostEqual(app_row['expectedCrossingTimeMinutes'],ref_row['expectedCrossingTimeMinutes'],delta=1e-6)
            self.assertLessEqual(inverse(app_row['aircraftMidpoint']['lat'],app_row['aircraftMidpoint']['lng'],ref_row['aircraftMidpoint']['lat'],ref_row['aircraftMidpoint']['lng'])[0],.0002)
    def test_csc_scenario_rows_carry_full_fields_for_every_leg(self):
        c=self.data['csc']
        rows=c['productionRows']
        self.assertEqual([r['leg'] for r in rows],list(range(1,11)))
        for r in rows:
            for key in ('expectedCrossingTimeMinutes','aircraftGroundTrackDegT','alongTrackDifferenceNm','crossTrackDifferenceNm','separationNm','plannedVesselSpeedKts','status'):
                self.assertIn(key,r)
            self.assertIsNone(r['actualVesselSpeedKts']) # no real vessel telemetry: null, never invented
    def test_appendix_q_official_print_against_independent_and_application(self):
        q=self.spec['appendixQ']; p=q['printed'];i=q['inputs'];app=self.data['appendixQ']['application']
        calc=appendix_q(i['xNm'],i['deNm'],i['yNm'],i['ddNm'],i['ztaNm2'],i['fs'],i['sweepWidthsNm'],i['speedsKts'],i['searchTimesHours'],i['assignedSNm'],p)
        expected={'e2Nm2':1002.7325,'eNm':31.66595174631579,'roNm':34.83254692094737,'aoNm2':7465.666319071053,'co':.695651235675133,'facilityEffortsNm2':[2065.5,3128.0],'totalEffortNm2':5193.5,'soNm':[6.468758724524837,6.612508918403166],'facilityAreasNm2':[2983.5,4420.0],'totalAdjustedAreaNm2':7403.5,'adjustedRadiusNm':34.65641634106266,'adjustedLengthNm':106.81283268212532,'adjustedWidthNm':69.31283268212532}
        for key,value in expected.items():
            if isinstance(value,list):
                for actual,exp in zip(calc[key],value):self.assertAlmostEqual(actual,exp,places=10)
            else:self.assertAlmostEqual(calc[key],value,places=10)
        statuses={(x['field'],x.get('index'),x['sourcePage']):x['reviewStatus'] for x in calc['registry'] if x['sourcePage']}
        self.assertEqual(statuses[('eNm',1,'Q-9')],'PASS')
        self.assertEqual(statuses[('eNm',2,'Q-11')],'REVIEW_REQUIRED')
        self.assertEqual(statuses[('aoNm2',1,'Q-11')],'REVIEW_REQUIRED')
        self.assertEqual(statuses[('co',1,'Q-11')],'PASS') # printed precision 0.70
        self.assertAlmostEqual(p['eAtQ9Nm']-p['eAtQ11Nm'],.01,places=8)
        self.assertAlmostEqual(app['fsNormal'],1.0999613,places=7) # production curve lookup remains separate from manual fs=1.10
        pages=self.data['appendixQ']['sourcePages']
        self.assertEqual([x['page'] for x in pages],[f'Q-{n}' for n in range(1,14)])
        self.assertTrue(all(x['sourceVerified'] for x in pages))

    def test_appendix_q_q4_q5_vector_arithmetic(self):
        wind=vector_sum([(175,168),(190,180),(210,210),(205,55.5)])
        self.assertAlmostEqual(wind['magnitude'],594.7551702187675,places=9)
        self.assertAlmostEqual(wind['bearing_deg_t'],194.11773393781937,places=9)
        asw=wind['magnitude']/18.75
        self.assertAlmostEqual(asw,31.720275744,places=6)
        current=vector_sum([(75,.8),(44,1.13)])
        self.assertAlmostEqual(current['magnitude'],1.861896473939789,places=9)
        self.assertAlmostEqual(current['bearing_deg_t'],56.78517158459597,places=9)
        self.assertAlmostEqual(math.sqrt(.3**2+.3**2),.4242640687119285,places=12)

    def test_appendix_q_q8_errors_and_source_pages(self):
        x=2+.15*184; de=18.75*.6; y=.1
        self.assertAlmostEqual(x,29.6,places=10);self.assertAlmostEqual(de,11.25,places=10)
        self.assertAlmostEqual(x*x+de*de+y*y,1002.7325,places=10)
        q=self.spec['appendixQ']
        self.assertEqual([x['page'] for x in q['sourcePages']],[f'Q-{n}' for n in range(1,14)])
        self.assertEqual(q['sourcePages'][-1]['data']['monteCarlo']['posPercent'],35.6)

if __name__=='__main__':unittest.main()
