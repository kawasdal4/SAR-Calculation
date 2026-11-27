import json, math, pathlib, unittest
from reference import direct,inverse,rectangle,parallel_sweep,plane,area,clip,csc
ROOT=pathlib.Path(__file__).parent

class IndependentValidation(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        p=ROOT/'work'/'production-output.json'
        if not p.exists(): raise RuntimeError('Run exporter first: npx --yes bun tools/independent-iamsar-validation/export.ts')
        cls.data=json.loads(p.read_text())
        cls.spec=json.loads((ROOT/'fixtures.json').read_text())
    def test_fixture_a_rotated_rectangles_and_prod_waypoints(self):
        self.assertEqual(len(self.data['fixtures']),4)
        for f in self.data['fixtures']:
            with self.subTest(fixture=f['id']):
                i=f['input']; expected=rectangle((0,0),40,20,i['orientationDeg']); projected=[plane(p,(0,0)) for p in expected]
                self.assertAlmostEqual(area(projected),800,delta=.1)
                self.assertEqual(len(f['output']['segments']),19) # 10 search legs + 9 connectors
                reference_waypoints=parallel_sweep((0,0),40,20,2,i['orientationDeg'])
                self.assertEqual(len(reference_waypoints),len(f['output']['waypoints']))
                waypoint_errors=[inverse(p['lat'],p['lng'],q[0],q[1])[0] for p,q in zip(f['output']['waypoints'],reference_waypoints)]
                self.assertLessEqual(max(waypoint_errors),.12)
                search=f['output']['segments'][::2]
                # First/last search legs sit 2 NM inside rectangle ends and do not lie on perimeter.
                for s in search:
                    d,az,_=inverse(s['from']['lat'],s['from']['lng'],s['to']['lat'],s['to']['lng'])
                    self.assertAlmostEqual(d,38,delta=.1); self.assertLess(abs((az-i['orientationDeg']+90)%180-90),.25)
                for s in f['output']['segments'][1::2]:
                    self.assertAlmostEqual(inverse(s['from']['lat'],s['from']['lng'],s['to']['lat'],s['to']['lng'])[0],2,delta=.1)
                self.assertEqual(f['output']['csp'],f['output']['waypoints'][0]);self.assertEqual(f['output']['exitPoint'],f['output']['waypoints'][-1])
                self.assertLessEqual(waypoint_errors[0],.12);self.assertLessEqual(waypoint_errors[-1],.12)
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
        for f,gap_expected,overlap_expected in [('B1',0,0),('B2',4,0),('B3',0,4)]:
            with self.subTest(fixture=f):
                item=next(x for x in self.data['areaFixtures'] if x['id']==f)
                pl=lambda polygon:[plane((p['lat'],p['lng']),(0,0)) for p in polygon]
                overall=pl(item['overall']);a=pl(item['a']);b=pl(item['b'])
                a_inside=clip(a,overall);b_inside=clip(b,overall);intersection=area(clip(a_inside,b_inside))
                gap=area(overall)-(area(a_inside)+area(b_inside)-intersection)
                self.assertAlmostEqual(area(overall),4000,delta=.1)
                self.assertAlmostEqual(gap,gap_expected,delta=.15)
                self.assertAlmostEqual(intersection,overlap_expected,delta=.15)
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
    def test_csc_midpoint_simulation_is_independent_for_every_search_leg(self):
        c=self.data['csc'];legs=c['segments'];track_start=c['vesselTrackStart'];track_end=c['vesselTrackEnd']
        vessel_track=inverse(track_start['lat'],track_start['lng'],track_end['lat'],track_end['lng'])[1]
        calculated=[];prior_nm=0;search_leg=0
        for segment in legs:
            d,brg,_=inverse(segment['from']['lat'],segment['from']['lng'],segment['to']['lat'],segment['to']['lng'])
            diff=abs((brg-vessel_track+90)%180-90)
            if abs(diff-90)<.5:
                search_leg+=1;mid=direct(segment['from']['lat'],segment['from']['lng'],brg,d/2)
                minute=(prior_nm+d/2)/c['aircraftTasKts']*60+max(0,search_leg-1)*c['turnTimeMinutes']
                vessel=direct(track_start['lat'],track_start['lng'],vessel_track,c['plannedVesselSpeedKts']*minute/60)
                calculated.append(inverse(mid[0],mid[1],vessel[0],vessel[1])[0])
            prior_nm+=d
        production=c['productionMidpoints']
        self.assertEqual(search_leg,10);self.assertEqual(len(production),10)
        differences=[abs(expected-actual['separationNm']) for expected,actual in zip(calculated,production)]
        # Fixture-specific comparison bound; not an operational acceptance criterion.
        self.assertLessEqual(max(differences),.1)
        self.assertAlmostEqual(csc(2,120,10)['advance_nm'],2,places=10)
    def test_appendix_q_official_print_against_independent_and_application(self):
        q=self.spec['appendixQ']; p=q['printed'];i=q['inputs'];app=self.data['appendixQ']['application']
        e=math.sqrt(i['xNm']**2+i['deNm']**2+i['yNm']**2);fz=e*e;zta=sum(p['effortsNm2']);zr=zta/fz;fs=1.1;ro=e*fs;ao=4*ro**2+2*ro*i['ddNm'];co=zta/ao;so=[w/co for w in i['sweepWidthsNm']]
        for k,v in [('totalEffortNm2',zta),('e2Nm2',fz),('zr',zr),('zrc',zr)]:self.assertAlmostEqual(app[k],v,places=8)
        self.assertAlmostEqual(app['fsNormal'],fs,delta=.0001) # digitized graph interpolation vs printed one-decimal factor
        self.assertAlmostEqual(app['roNm'],ro,delta=.002);self.assertAlmostEqual(app['aoNm2'],ao,delta=.5);self.assertAlmostEqual(app['co'],co,delta=.0001)
        for a,b in zip(app['soNm'],so):self.assertAlmostEqual(a,b,delta=.002)
        self.assertAlmostEqual(zta,p['totalEffortNm2'],places=8);self.assertAlmostEqual(fz,p['e2Nm2'],delta=.05)
        # Discrepancies printed by source are evidence for review, not adjusted to force a match.
        self.assertAlmostEqual(app['aoNm2']-p['aoNm2'],1.2328,delta=.02)
        self.assertAlmostEqual(app['soNm'][0]-p['soNm'][0],.0184,delta=.002)
        self.assertAlmostEqual(app['soNm'][1]-p['soNm'][1],.1621,delta=.003)
        self.assertAlmostEqual(p['eAtQ9Nm']-p['eAtQ11Nm'],.01,places=8)

if __name__=='__main__':unittest.main()
